"""Step 2: train and evaluate the Rapid KL ridership forecaster, 1 to 28 days ahead. Usage: python model.py [--production]"""
import datetime as dt
import json
import sys
import warnings
from pathlib import Path

import holidays
import numpy as np
import pandas as pd
import xgboost as xgb

HERE = Path(__file__).parent
# Averages over windows with no data yet (a station before it opened) are expected and become "no value".
warnings.filterwarnings("ignore", message="All-NaN slice encountered|Mean of empty slice")
OUT = HERE / "results"
SEED = 42
HORIZONS = [1, 2, 3, 5, 7, 10, 14, 21, 28]
MAX_HORIZON = 28
TRAIN_START, VALID_START, TEST_START = pd.Timestamp("2023-04-01"), pd.Timestamp("2025-05-12"), pd.Timestamp("2025-11-12")
TEST_END = pd.Timestamp("2026-11-11")  # fixed, so the test year stays the same year when newer data arrives
MIN_USUAL = 30  # series-days with a usual level below this are too small and noisy to score as percentages
LINE_CODES = ["KJ", "AG", "SP", "KG", "PYL", "MR", "SA"]
KIND_WEIGHT = {0: 20.0, 1: 5.0, 2: 1.0}  # network, line, station: there are 166 stations but one network, so balance them

BASE_FEATURES = [
    "horizon", "dow", "is_weekend", "month", "day_of_month", "kind", "line", "scale",
    "public_holiday", "days_to_holiday", "days_since_holiday", "bridge_day", "ramadan", "raya_offset", "cny_offset",
    "holidays_in_usual", "last_week_dev", "last_week_holiday", "last_known_dev", "recent_dev", "trend",
    "last_year_dev", "last_year_holiday",
]
HOLIDAY_FEATURES = ["school_holiday", "holiday_type", "off_run", "last_year_school_holiday"]

# Design switches, each tried on the validation period (see experiments.py); these are the values that were kept.
CONFIG = {
    "clean_usual": True,     # leave public holidays and disrupted days out of the "usual level"
    "rich_holidays": False,  # school holidays, the kind of holiday, and how long the break is (did not help consistently)
    "holiday_weight": 1.0,   # extra training weight for days in holiday periods
    "rain": False,           # same-day rainfall (tested as an upper bound; see experiments.py)
    # The next two are off: neutral on the test year and worse the day after a Bukit Jalil spike (see results/experiments.json).
    "clip_dev": None,        # cap on how far (log scale) a past day may sit from its usual level when used as a model input
    "drop_spikes": None,     # leave station days more than this far (log scale) above usual out of training
}
# Bump when a design change makes older saved models unsuitable; a model saved with another value is not used.
DESIGN = "v3"


def features() -> list[str]:
    return BASE_FEATURES + (HOLIDAY_FEATURES if CONFIG["rich_holidays"] else []) + (["rain_mm"] if CONFIG["rain"] else [])


# KL and Selangor school holidays (Kumpulan B). 2027 isn't published yet: add it, or 2027 days count as term time.
SCHOOL_HOLIDAYS = [
    ("2022-12-10", "2023-01-02"), ("2023-02-18", "2023-03-19"), ("2023-04-22", "2023-04-30"), ("2023-05-27", "2023-06-04"),
    ("2023-08-26", "2023-09-03"), ("2023-12-16", "2024-01-01"), ("2024-02-10", "2024-03-10"), ("2024-05-25", "2024-06-02"),
    ("2024-09-14", "2024-09-22"), ("2024-12-21", "2024-12-29"), ("2025-01-18", "2025-02-16"), ("2025-05-29", "2025-06-09"),
    ("2025-09-13", "2025-09-21"), ("2025-12-20", "2026-01-11"), ("2026-03-21", "2026-03-29"), ("2026-05-23", "2026-06-07"),
    ("2026-08-29", "2026-09-06"), ("2026-12-05", "2026-12-31"),
]
HOLIDAY_TYPES = [  # checked in order against the holiday's Malay name
    ("Raya Puasa", 1), ("Tahun Baharu Cina", 2), ("Deepavali", 3), ("Krismas", 4), ("Tahun Baharu", 4), ("Raya Qurban", 5),
    ("Kebangsaan", 6), ("Hari Malaysia", 6), ("Pekerja", 6), ("Agong", 6),
]


def load() -> tuple[pd.DataFrame, pd.DataFrame]:
    """Returns (entries indexed by date, series metadata)."""
    entries = pd.read_parquet(HERE / "entries.parquet")
    meta = pd.DataFrame({"series": entries.columns})
    meta["kind"] = np.where(meta["series"] == "ALL", 0, np.where(meta["series"].str.startswith("LINE:"), 1, 2))
    code = meta["series"].str.replace("LINE:", "", regex=False).str.extract(r"^([A-Z]+)")[0]
    meta["line"] = [LINE_CODES.index(c) if c in LINE_CODES else -1 for c in code]
    return entries, meta


def calendar(days: pd.DatetimeIndex) -> pd.DataFrame:
    """Calendar facts for each day. Kuala Lumpur public holidays; Islamic dates in future years are the library's estimates."""
    my = holidays.MY(subdiv="KUL", years=range(days[0].year - 1, days[-1].year + 2))
    holiday_dates = np.array(sorted(pd.Timestamp(d) for d in my), dtype="datetime64[D]")
    named = lambda text: np.array(sorted(pd.Timestamp(d) for d, n in my.items() if n == text), dtype="datetime64[D]")
    day = days.to_numpy(dtype="datetime64[D]")

    def nearest_offset(anchors: np.ndarray) -> np.ndarray:  # signed days from the nearest anchor date
        position = np.clip(np.searchsorted(anchors, day), 1, len(anchors) - 1)
        before, after = (day - anchors[position - 1]).astype(int), (day - anchors[position]).astype(int)
        return np.where(np.abs(before) <= np.abs(after), before, after)

    is_holiday = np.isin(day, holiday_dates)
    position = np.searchsorted(holiday_dates, day)
    to_next = (holiday_dates[np.clip(position, 0, len(holiday_dates) - 1)] - day).astype(int)
    since_prev = (day - holiday_dates[np.clip(np.searchsorted(holiday_dates, day, side="right") - 1, 0, None)]).astype(int)
    dow = days.dayofweek.to_numpy()
    raya = nearest_offset(named("Hari Raya Puasa"))
    kind_of = lambda name: next((code for text, code in HOLIDAY_TYPES if text in name), 7)
    holiday_type = np.array([kind_of(my.get(pd.Timestamp(d).date())) if h else 0 for d, h in zip(day, is_holiday)])
    # Length of the unbroken run of days off (weekends and public holidays) that a day belongs to; 0 on a working day.
    off = is_holiday | (dow >= 5)
    run_id = np.cumsum(np.r_[True, off[1:] != off[:-1]])
    off_run = np.where(off, pd.Series(off).groupby(run_id).transform("size").to_numpy(), 0)
    school = np.any([(days >= pd.Timestamp(a)) & (days <= pd.Timestamp(b)) for a, b in SCHOOL_HOLIDAYS], axis=0)
    rain_file = HERE / "rain.parquet"
    rain = pd.read_parquet(rain_file)["rain_mm"].reindex(days).to_numpy() if CONFIG["rain"] and rain_file.exists() else np.full(len(days), np.nan)
    frame = pd.DataFrame({
        "dow": dow,
        "is_weekend": (dow >= 5).astype(np.float32),
        "month": days.month.to_numpy(),
        "day_of_month": days.day.to_numpy(),
        "public_holiday": is_holiday.astype(np.float32),
        "days_to_holiday": np.clip(to_next, 0, 10),
        "days_since_holiday": np.clip(since_prev, 0, 10),
        # A working day squeezed between a holiday and a weekend, when many people take leave.
        "bridge_day": ((~is_holiday) & (((dow == 0) & np.isin(day + 1, holiday_dates)) | ((dow == 4) & np.isin(day - 1, holiday_dates)))).astype(np.float32),
        "ramadan": ((raya >= -30) & (raya < 0)).astype(np.float32),
        "raya_offset": np.clip(raya, -15, 15),
        "cny_offset": np.clip(nearest_offset(named("Tahun Baharu Cina")), -15, 15),
        "school_holiday": school.astype(np.float32),
        "holiday_type": holiday_type,
        "off_run": np.clip(off_run, 0, 9),
        "rain_mm": rain,
    }, index=days)
    return frame


def same_weekday_median(values: np.ndarray, weeks: int) -> np.ndarray:
    pad = 7 * weeks
    padded = np.full((pad + len(values), values.shape[1]), np.nan, dtype=np.float32)
    padded[pad:] = values
    stack = np.stack([padded[pad - 7 * k: pad - 7 * k + len(values)] for k in range(1, weeks + 1)])
    with np.errstate(all="ignore"):
        return np.nanmedian(stack, axis=0)


def history_arrays(values: np.ndarray, holiday: np.ndarray | None = None) -> tuple[np.ndarray, np.ndarray]:
    """usual[t] is the median of recent same weekdays before t (clean version skips holidays and disrupted days); dev[t] is the log gap."""
    usual = same_weekday_median(values, 6)
    if CONFIG["clean_usual"] and holiday is not None:
        skip = (holiday[: len(values)] > 0)[:, None] | (values < 0.5 * usual)
        cleaned = same_weekday_median(np.where(skip, np.nan, values), 8)
        usual = np.where(np.isfinite(cleaned), cleaned, usual)
    dev = np.log1p(values) - np.log1p(usual)
    return usual.astype(np.float32), dev.astype(np.float32)


def at(array: np.ndarray, index: np.ndarray) -> np.ndarray:
    """array[index] with out-of-range rows returned as NaN instead of wrapping round."""
    ok = (index >= 0) & (index < len(array))
    out = np.full((len(index), *array.shape[1:]), np.nan, dtype=np.float32)
    out[ok] = array[index[ok]]
    return out


def build(values: np.ndarray, cal: pd.DataFrame, meta: pd.DataFrame, targets: np.ndarray, horizon: int, keep_unknown_targets: bool = False) -> pd.DataFrame:
    """One row per (target day, series) for one horizon; values may be shorter than cal when forecasting the future."""
    holiday = cal["public_holiday"].to_numpy()
    usual, dev = history_arrays(values, holiday)
    n_series = values.shape[1]
    weeks_back = -(-horizon // 7)
    cutoff = targets - horizon
    anchor = targets - 7 * (weeks_back - 1)  # usual[anchor] uses the six same weekdays ending at target - 7*weeks_back, all <= cutoff
    # usual needs rows up to `anchor`, which can lie beyond the known data when forecasting: extend with NaN days first.
    reach = int(max(anchor.max(), targets.max())) + 1
    if reach > len(values):
        pad = np.full((reach - len(values), n_series), np.nan, dtype=np.float32)
        values = np.vstack([values, pad])
        usual, dev = history_arrays(values, np.r_[holiday, np.zeros(max(0, reach - len(holiday)))])
    base = at(usual, anchor)

    same_weekdays = np.stack([at(holiday, targets - 7 * (weeks_back + k)) for k in range(6)])
    mean_dev = lambda lo, hi: np.stack([np.nanmean(dev[max(0, c + lo): c + hi + 1], axis=0) if c + hi >= 0 else np.full(n_series, np.nan) for c in cutoff])
    level = lambda lo, hi: np.stack([np.nanmean(values[max(0, c + lo): c + hi + 1], axis=0) if c + hi >= 0 else np.full(n_series, np.nan) for c in cutoff])
    cap = CONFIG["clip_dev"]
    if cap:  # inputs only: the target `y` below keeps the real value
        dev = np.clip(dev, -cap, cap)
    with np.errstate(all="ignore"):
        recent_dev = mean_dev(-6, 0)
        trend = np.log1p(level(-27, 0)) - np.log1p(level(-55, -28))
        last_year = np.nanmean(np.stack([at(dev, targets - 364 + s) for s in (-7, 0, 7)]), axis=0)

    shape = (len(targets), n_series)
    per_day = lambda column: np.broadcast_to(cal[column].to_numpy()[targets][:, None], shape)
    per_series = lambda a: np.broadcast_to(np.asarray(a)[None, :], shape)
    columns = {
        "horizon": np.full(shape, horizon), **{c: per_day(c) for c in ("dow", "is_weekend", "month", "day_of_month", "public_holiday", "days_to_holiday", "days_since_holiday", "bridge_day", "ramadan", "raya_offset", "cny_offset", "school_holiday", "holiday_type", "off_run", "rain_mm")},
        "last_year_school_holiday": np.broadcast_to(at(cal["school_holiday"].to_numpy(), targets - 364)[:, None], shape),
        "kind": per_series(meta["kind"]), "line": per_series(meta["line"]), "scale": np.log1p(base),
        "holidays_in_usual": np.broadcast_to(np.nansum(same_weekdays, axis=0)[:, None], shape),
        "last_week_dev": np.clip(np.log1p(at(values, targets - 7 * weeks_back)) - np.log1p(base), -cap, cap) if cap else np.log1p(at(values, targets - 7 * weeks_back)) - np.log1p(base),
        "last_week_holiday": np.broadcast_to(at(holiday, targets - 7 * weeks_back)[:, None], shape),
        "last_known_dev": at(dev, cutoff), "recent_dev": recent_dev, "trend": trend,
        "last_year_dev": last_year, "last_year_holiday": np.broadcast_to(at(holiday, targets - 364)[:, None], shape),
    }
    frame = pd.DataFrame({name: np.asarray(v, dtype=np.float32).ravel() for name, v in columns.items()})
    frame["day_idx"] = np.broadcast_to(targets[:, None], shape).ravel()
    frame["series_idx"] = np.broadcast_to(np.arange(n_series)[None, :], shape).ravel()
    frame["usual"] = base.ravel()
    frame["last_week"] = at(values, targets - 7 * weeks_back).ravel()
    frame["last_year"] = at(values, targets - 364).ravel()  # the same weekday a year earlier, a baseline that knows nothing else
    frame["actual"] = at(values, targets).ravel()
    frame["y"] = np.log1p(frame["actual"]) - np.log1p(frame["usual"])
    special = (frame["public_holiday"] > 0) | (frame["bridge_day"] > 0) | (frame["raya_offset"].abs() <= 7) | (frame["cny_offset"].abs() <= 5)
    frame["weight"] = (frame["kind"].map(KIND_WEIGHT) * np.where(special, CONFIG["holiday_weight"], 1.0)).astype(np.float32)
    usable = frame["usual"] >= MIN_USUAL
    return frame[usable] if keep_unknown_targets else frame[usable & np.isfinite(frame["y"])]


def predict(model: xgb.Booster, frame: pd.DataFrame) -> np.ndarray:
    log_pred = np.log1p(frame["usual"].to_numpy()) + model.predict(xgb.DMatrix(frame[features()], feature_names=features()))
    return np.maximum(np.expm1(log_pred), 0)


KIND_NAMES = {0: "network", 1: "lines", 2: "stations"}


def special_days(frame: pd.DataFrame) -> pd.Series:
    """Public holidays, bridge days and the weeks around Hari Raya and Chinese New Year."""
    return (frame["public_holiday"] > 0) | (frame["bridge_day"] > 0) | (frame["raya_offset"].abs() <= 7) | (frame["cny_offset"].abs() <= 5)


def range_offsets(model: xgb.Booster, frame: pd.DataFrame) -> np.ndarray:
    return model.predict(xgb.DMatrix(frame[features()], feature_names=features()))


HORIZON_BUCKETS = (("1-7", 1, 7), ("8-28", 8, 28))  # the range is calibrated separately for near and far forecasts


def calibrate_range(model: xgb.Booster, held_out: pd.DataFrame) -> dict:
    """Conformal correction: how far each end of the raw range must move so 80% of held-out outcomes fall inside it."""
    offsets = range_offsets(model, held_out)
    y = held_out["y"].to_numpy()
    miss = np.maximum(offsets[:, 0] - y, y - offsets[:, 1])  # how far outside the raw range the outcome fell (negative = inside)
    special = special_days(held_out).to_numpy()
    horizon = held_out["horizon"].to_numpy()
    quantile = lambda rows: round(float(np.quantile(miss[rows], 0.8)), 5) if rows.sum() >= 50 else None
    out = {}
    for k, name in KIND_NAMES.items():
        rows = (held_out["kind"] == k).to_numpy()
        out[name] = {}
        for day, mask in (("holidayPeriods", special), ("ordinaryDays", ~special)):
            pooled = quantile(rows & mask)
            pooled = 0.0 if pooled is None else pooled
            out[name][day] = {}
            for label, lo, hi in HORIZON_BUCKETS:
                value = quantile(rows & mask & (horizon >= lo) & (horizon <= hi))
                out[name][day][label] = pooled if value is None else value
    return out


def predict_range(model: xgb.Booster, frame: pd.DataFrame, centre: np.ndarray, correction: dict | None = None) -> tuple[np.ndarray, np.ndarray]:
    """Low and high ends of the likely range, never crossing the central forecast."""
    offsets = range_offsets(model, frame)
    widen = np.zeros(len(frame))
    if correction:
        special = special_days(frame).to_numpy()
        horizon = frame["horizon"].to_numpy()
        for k, name in KIND_NAMES.items():
            rows = (frame["kind"] == k).to_numpy()
            for day, mask in (("holidayPeriods", special), ("ordinaryDays", ~special)):
                entry = correction[name][day]
                if isinstance(entry, dict):
                    for label, lo, hi in HORIZON_BUCKETS:
                        widen[rows & mask & (horizon >= lo) & (horizon <= hi)] = entry[label]
                else:  # a file written before the correction depended on the horizon
                    widen[rows & mask] = entry
    base = np.log1p(frame["usual"].to_numpy())
    low = np.maximum(np.expm1(base + offsets[:, 0] - widen), 0)
    high = np.maximum(np.expm1(base + offsets[:, 1] + widen), 0)
    return np.minimum(low, centre), np.maximum(high, centre)


def scores(actual: np.ndarray, predicted: np.ndarray) -> dict:
    error = predicted - actual
    return {"mae": round(float(np.mean(np.abs(error))), 1), "wape": round(float(np.sum(np.abs(error)) / np.sum(actual)), 4),
            "rmse": round(float(np.sqrt(np.mean(error**2))), 1), "rows": int(len(actual))}


QUANTILES = [0.1, 0.9]  # the "likely range": 8 in 10 outcomes should fall between these


PARAMS = dict(objective="reg:squarederror", tree_method="hist", max_depth=7, learning_rate=0.05, subsample=0.8, colsample_bytree=0.8,
              min_child_weight=30, reg_lambda=2.0, seed=SEED, nthread=4)


def training_rows(frame: pd.DataFrame) -> pd.DataFrame:
    """Rows the model learns from; CONFIG["drop_spikes"] leaves out station days far above usual. Public holidays are kept."""
    limit = CONFIG["drop_spikes"]
    if not limit:
        return frame
    spike = (frame["kind"] == 2) & (frame["public_holiday"] == 0) & (frame["y"] > limit)
    return frame[~spike]


def fit(frame: pd.DataFrame, rounds: int, valid: pd.DataFrame | None = None, quantiles: bool = False) -> xgb.Booster:
    frame = training_rows(frame)
    if quantiles:  # one model that predicts both ends of the range, so the range can widen where outcomes are less certain
        matrix = xgb.QuantileDMatrix(frame[features()], label=frame["y"], weight=frame["weight"], feature_names=features())
        return xgb.train({**PARAMS, "objective": "reg:quantileerror", "quantile_alpha": QUANTILES}, matrix, num_boost_round=rounds)
    matrix = lambda f: xgb.DMatrix(f[features()], label=f["y"], weight=f["weight"], feature_names=features())
    if valid is None:
        return xgb.train(PARAMS, matrix(frame), num_boost_round=rounds)
    return xgb.train(PARAMS, matrix(frame), num_boost_round=rounds, evals=[(matrix(valid), "valid")], early_stopping_rounds=60, verbose_eval=200)


def frames_for(values, cal, meta, days: np.ndarray) -> pd.DataFrame:
    return pd.concat([build(values, cal, meta, days, h) for h in HORIZONS], ignore_index=True)


# Recent-miss nudge, network only: errors carry over a day or two, so the first days shift by a share of last week's median miss.
SPIKE_RATIO, SPIKE_MIN = 1.8, 1500  # a station day this far above its forecast is an event (concert, match), not demand
MISS_WINDOW, MISS_MIN_DAYS, MISS_CAP = 7, 4, 0.12
MISS_HORIZONS = [1, 2, 3, 5, 7, 10]
MISS_STEPS = [0.25, 0.5, 0.75, 1.0]
MISS_MIN_GAIN = 0.02  # a weight is kept only if it cuts the validation error by at least this share


def is_spike(actual, forecast):
    """True where a station's real figure is far above its forecast (works on numbers and on arrays)."""
    return (actual > SPIKE_RATIO * forecast) & (actual - forecast >= SPIKE_MIN)


def recent_median(misses: dict, cutoff: pd.Timestamp, window: int, min_days: int) -> float | None:
    """Median miss over the window days ending at cutoff; None when fewer than min_days of them are known."""
    known = [v for d, v in misses.items() if cutoff - pd.Timedelta(days=window) < d <= cutoff and np.isfinite(v)]
    return float(np.median(known)) if len(known) >= min_days else None


def correction_weight(horizon: int, weights: dict) -> float:
    """Weight for any horizon: straight lines between the calibrated ones, falling to zero four days after the last."""
    keys = sorted(int(k) for k in weights)
    return float(np.interp(horizon, keys + [keys[-1] + 4], [float(weights[str(k)]) for k in keys] + [0.0]))


def network_misses(frame: pd.DataFrame) -> pd.Series:
    """Network log(actual / forecast) per day from the one-day-ahead rows, with station events taken out of the actual."""
    h1 = frame[frame["horizon"] == 1]
    net, stations = h1[h1["kind"] == 0].set_index("day_idx"), h1[h1["kind"] == 2]
    excess = (stations["actual"] - stations["model"]).where(is_spike(stations["actual"], stations["model"]), 0.0).groupby(stations["day_idx"]).sum()
    adjusted = (net["actual"] - excess.reindex(net.index).fillna(0.0)).clip(lower=1.0)
    return np.log(adjusted) - np.log(net["model"])


def known_miss(miss: pd.Series, rows: pd.DataFrame) -> np.ndarray:
    """For each forecast row, the median recent miss that was known when it was made (NaN when there was too little to go on)."""
    full = miss.reindex(range(int(miss.index.min()) - MISS_WINDOW, int(miss.index.max()) + 1))
    median = full.rolling(MISS_WINDOW, min_periods=MISS_MIN_DAYS).median().clip(-MISS_CAP, MISS_CAP)
    return median.reindex((rows["day_idx"] - rows["horizon"]).to_numpy()).to_numpy()


def choose_weights(held_out: pd.DataFrame) -> tuple[dict, dict]:
    """Per-horizon weight of the recent miss, chosen on `held_out` (which must carry the model's forecast in `model`)."""
    miss = network_misses(held_out)
    network = held_out[held_out["kind"] == 0]
    weights, detail = {}, {}
    for h in MISS_HORIZONS:
        rows = network[network["horizon"] == h]
        known = np.nan_to_num(known_miss(miss, rows))
        wape = lambda pred: float(np.abs(pred - rows["actual"].to_numpy()).sum() / rows["actual"].sum())
        base, best, best_k = wape(rows["model"].to_numpy()), None, 0.0
        for k in MISS_STEPS:
            error = wape(rows["model"].to_numpy() * np.exp(k * known))
            if error < base * (1 - MISS_MIN_GAIN) and (best is None or error < best):
                best, best_k = error, k
        weights[str(h)] = best_k
        detail[str(h)] = {"before": round(base, 4), "after": round(best if best is not None else base, 4), "weight": best_k}
    return (weights if any(weights.values()) else {}), detail


def week_bootstrap(fair: pd.DataFrame, special: pd.Series, reps: int = 2000) -> dict:
    """95% ranges for the error figures, resampling whole calendar weeks because days in one week aren't independent."""
    rng = np.random.default_rng(SEED)
    weeks, inverse = np.unique((fair["day_idx"] // 7).to_numpy(), return_inverse=True)
    draws = rng.integers(0, len(weeks), size=(reps, len(weeks)))
    actual, err_model, err_usual = fair["actual"].to_numpy(), (fair["model"] - fair["actual"]).abs().to_numpy(), (fair["usual"] - fair["actual"]).abs().to_numpy()
    sp = special.to_numpy()
    interval = lambda x: [round(float(v), 4) for v in np.nanpercentile(x, [2.5, 97.5])]
    out = {}
    for name, k in {"network": 0, "lines": 1, "stations": 2}.items():
        rows = (fair["kind"] == k).to_numpy()
        out[name] = {}
        for day, sel in (("all", rows), ("holidayPeriods", rows & sp), ("ordinaryDays", rows & ~sp)):
            total = lambda col: np.bincount(inverse[sel], weights=col[sel], minlength=len(weeks))[draws].sum(axis=1)
            a, mm, uu = total(actual), total(err_model), total(err_usual)
            with np.errstate(all="ignore"):
                model_wape, usual_wape = np.where(a > 0, mm / a, np.nan), np.where(a > 0, uu / a, np.nan)
                out[name][day] = {"model": interval(model_wape), "usual": interval(usual_wape), "gainOverUsual": interval(1 - model_wape / usual_wape)}
    return out


def evaluate() -> None:
    OUT.mkdir(exist_ok=True)
    entries, meta = load()
    values, days = entries.to_numpy(dtype=np.float32), entries.index
    cal = calendar(days)
    idx = lambda ts: int((ts - days[0]).days)
    train = frames_for(values, cal, meta, np.arange(idx(TRAIN_START), idx(VALID_START)))
    valid = frames_for(values, cal, meta, np.arange(idx(VALID_START), idx(TEST_START)))
    test = frames_for(values, cal, meta, np.arange(idx(TEST_START), idx(TEST_END) + 1))
    print({"train": len(train), "valid": len(valid), "test": len(test)})

    probe = fit(train, 3000, valid)
    rounds = probe.best_iteration + 1
    valid = valid.assign(model=predict(probe, valid))
    valid_scores = {"model": scores(valid["actual"].to_numpy(), valid["model"].to_numpy()), "usual": scores(valid["actual"].to_numpy(), valid["usual"].to_numpy())}
    miss_weights, miss_detail = choose_weights(valid)  # the recent-miss nudge is tuned here, before the test year is looked at
    print("recent-miss weights (chosen on validation):", miss_weights)
    print("validation:", valid_scores, "trees:", rounds)

    model = fit(pd.concat([train, valid], ignore_index=True), rounds)
    model.set_attr(design=DESIGN)
    model.save_model(OUT / "model.json")
    # The range model is calibrated on the validation period, which a model fitted on the training period alone has not seen.
    correction = calibrate_range(fit(train, rounds, quantiles=True), valid)
    range_model = fit(pd.concat([train, valid], ignore_index=True), rounds, quantiles=True)
    test = test.copy()
    test["model"] = predict(model, test)
    test["low"], test["high"] = predict_range(range_model, test, test["model"].to_numpy(), correction)
    fair = test[np.isfinite(test["last_week"])]

    def block(frame: pd.DataFrame) -> dict:
        actual = frame["actual"].to_numpy()
        out = {name: scores(actual, frame[name].to_numpy()) for name in ("model", "usual", "last_week")}
        has_year = frame[np.isfinite(frame["last_year"])]  # a series with under a year of history has no last-year figure
        out["last_year"] = scores(has_year["actual"].to_numpy(), has_year["last_year"].to_numpy())
        out["last_year"]["modelOnSameRows"] = round(float(scores(has_year["actual"].to_numpy(), has_year["model"].to_numpy())["wape"]), 4)
        out["improvementOverUsual"] = round(1 - out["model"]["mae"] / out["usual"]["mae"], 4)
        out["improvementOverLastWeek"] = round(1 - out["model"]["mae"] / out["last_week"]["mae"], 4)
        return out

    kinds = {"network": 0, "lines": 1, "stations": 2}
    special = (fair["public_holiday"] > 0) | (fair["bridge_day"] > 0) | (fair["raya_offset"].abs() <= 7) | (fair["cny_offset"].abs() <= 5)
    metrics = {
        "design": DESIGN,
        "trainedOn": dt.date.today().isoformat(),
        "data": {"source": "Daily Origin-Destination Ridership: Rapid Rail (KV), data.gov.my, CC BY 4.0", "series": int(len(meta)),
                 "stations": int((meta["kind"] == 2).sum()), "period": [str(days[0].date()), str(days[-1].date())],
                 "train": [str(TRAIN_START.date()), str((TEST_START - pd.Timedelta(days=1)).date())], "test": [str(TEST_START.date()), str(TEST_END.date())],
                 "trainRows": int(len(train) + len(valid)), "testRows": int(len(fair))},
        "model": {"type": "XGBoost regression on the log deviation from the usual level", "trees": int(rounds), "features": features(), "config": CONFIG, "horizons": HORIZONS},
        "validation": valid_scores,
        "byKind": {name: block(fair[fair["kind"] == k]) for name, k in kinds.items()},
        "byHorizon": {name: {str(h): block(fair[(fair["kind"] == k) & (fair["horizon"] == h)]) for h in HORIZONS} for name, k in kinds.items()},
        "byDayType": {name: {"holidayPeriods": block(fair[(fair["kind"] == k) & special]), "ordinaryDays": block(fair[(fair["kind"] == k) & ~special])} for name, k in kinds.items()},
    }
    # How wide the error has been (10th to 90th percentile of actual / forecast) by kind and horizon; used as the forecast range.
    ratio = np.log1p(fair["actual"]) - np.log1p(fair["model"])
    bucket = pd.cut(fair["horizon"], [0, 7, 14, 28], labels=["1-7", "8-14", "15-28"])
    metrics["intervals"] = {name: {str(b): [round(float(np.expm1(q)), 4) for q in ratio[(fair["kind"] == k) & (bucket == b)].quantile([0.1, 0.9])] for b in bucket.cat.categories} for name, k in kinds.items()}
    # About 80% of real outcomes should fall inside the range. The fixed-width range is the old method, for comparison.
    fixed = pd.DataFrame(index=fair.index, columns=["lo", "hi"], dtype=float)
    for name, k in kinds.items():
        for b in bucket.cat.categories:
            rows = (fair["kind"] == k) & (bucket == b)
            fixed.loc[rows, "lo"], fixed.loc[rows, "hi"] = fair.loc[rows, "model"] * (1 + metrics["intervals"][name][str(b)][0]), fair.loc[rows, "model"] * (1 + metrics["intervals"][name][str(b)][1])
    inside = lambda lo, hi, rows: round(float(((fair["actual"] >= lo) & (fair["actual"] <= hi))[rows].mean()), 4)
    width = lambda lo, hi, rows: round(float(((hi - lo) / fair["model"].clip(lower=1))[rows].median()), 4)
    metrics["rangeCorrection"] = correction
    metrics["rangeCoverage"] = {
        name: {day: {"quantile": inside(fair["low"], fair["high"], rows), "fixed": inside(fixed["lo"], fixed["hi"], rows),
                     "quantileWidth": width(fair["low"], fair["high"], rows), "fixedWidth": width(fixed["lo"], fixed["hi"], rows)}
               for day, rows in (("all", fair["kind"] == k), ("holidayPeriods", (fair["kind"] == k) & special), ("ordinaryDays", (fair["kind"] == k) & ~special))}
        for name, k in kinds.items()}
    # Nudge on the untouched test year, using the model's own one-day-ahead misses as the live site does.
    test_miss = network_misses(test)
    net_rows = fair[fair["kind"] == 0]
    test_detail = {}
    for h in MISS_HORIZONS:
        rows = net_rows[net_rows["horizon"] == h]
        adjusted = rows["model"].to_numpy() * np.exp(float(miss_weights.get(str(h), 0.0)) * np.nan_to_num(known_miss(test_miss, rows)))
        test_detail[str(h)] = {"before": round(float((rows["model"] - rows["actual"]).abs().sum() / rows["actual"].sum()), 4),
                               "after": round(float(np.abs(adjusted - rows["actual"].to_numpy()).sum() / rows["actual"].sum()), 4)}
    metrics["recentMiss"] = {"window": MISS_WINDOW, "minDays": MISS_MIN_DAYS, "cap": MISS_CAP, "weights": miss_weights, "validation": miss_detail, "test": test_detail,
                             "appliesTo": "network only; lines and stations did not improve"}
    for name, k in kinds.items():
        rows = fair["kind"] == k
        covered = (fair["actual"] >= fair["low"]) & (fair["actual"] <= fair["high"])
        metrics["rangeCoverage"][name]["byHorizon"] = {label: {"quantile": round(float(covered[rows & fair["horizon"].between(lo, hi)].mean()), 4)} for label, lo, hi in HORIZON_BUCKETS}
    metrics["bootstrap95"] = week_bootstrap(fair, special)
    sample = fair.sample(min(30000, len(fair)), random_state=SEED)
    contributions = np.abs(model.predict(xgb.DMatrix(sample[features()], feature_names=features()), pred_contribs=True)[:, :-1]).mean(axis=0)
    metrics["featureImportance"] = [{"feature": f, "share": round(float(s), 4)} for f, s in sorted(zip(features(), contributions / contributions.sum()), key=lambda x: -x[1])]
    (OUT / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    test[["day_idx", "series_idx", "horizon", "actual", "model", "usual", "last_week"]].to_parquet(OUT / "backtest.parquet", index=False)

    for name in kinds:
        b = metrics["byKind"][name]
        print(f"{name:9} model WAPE {b['model']['wape']:.3f}  usual {b['usual']['wape']:.3f}  last-week {b['last_week']['wape']:.3f}  gain vs usual {b['improvementOverUsual']:.1%}  vs last-week {b['improvementOverLastWeek']:.1%}")
    for h in HORIZONS:
        b = metrics["byHorizon"]["network"][str(h)]
        print(f"network h={h:>2}  model {b['model']['wape']:.3f}  usual {b['usual']['wape']:.3f}  last-week {b['last_week']['wape']:.3f}")
    for name in kinds:
        d = metrics["byDayType"][name]
        print(f"{name:9} holiday periods: model {d['holidayPeriods']['model']['wape']:.3f} usual {d['holidayPeriods']['usual']['wape']:.3f} | ordinary: model {d['ordinaryDays']['model']['wape']:.3f} usual {d['ordinaryDays']['usual']['wape']:.3f}")
    for name in kinds:
        print(f"{name:9} range coverage:", metrics["rangeCoverage"][name])
    print("intervals:", metrics["intervals"]["network"], "| top features:", [(f["feature"], f["share"]) for f in metrics["featureImportance"][:7]])


def production() -> None:
    """Refit on every day available, with the tree count chosen during evaluation, to forecast future dates."""
    rounds = json.loads((OUT / "metrics.json").read_text(encoding="utf-8"))["model"]["trees"]
    entries, meta = load()
    values, days = entries.to_numpy(dtype=np.float32), entries.index
    everything = frames_for(values, calendar(days), meta, np.arange(int((TRAIN_START - days[0]).days), len(days)))
    for name, quantiles in (("model_production.json", False), ("model_production_range.json", True)):
        booster = fit(everything, rounds, quantiles=quantiles)
        booster.set_attr(design=DESIGN)
        booster.save_model(OUT / name)
    print(f"production model: {len(everything):,} rows through {days[-1].date()}, {rounds} trees")


if __name__ == "__main__":
    production() if "--production" in sys.argv else evaluate()
