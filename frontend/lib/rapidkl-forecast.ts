import "server-only";
import seed from "@/lib/rapidkl-forecast-seed.json";

export type RapidKlSeries = {
  id: string;
  label: string;
  kind: "network" | "lines" | "stations";
  history: (number | null)[];
  forecast: number[];
  low: number[];
  high: number[];
  usual: number[];
};

type Accuracy = { model: number; usual: number; lastWeek: number; lastYear?: number; holidayModel: number; holidayUsual: number };

/** One forecast that has since been checked against the real figure. Fields after `actual` only exist in files written by the newer pipeline. */
export type TrackEntry = {
  date: string;
  madeOn: string;
  daysAhead: number;
  forecast: number;
  actual: number;
  rawForecast?: number;
  adjActual?: number;
  low?: number;
  high?: number;
  events?: { station: string; extra: number }[];
};

export type RapidKlForecast = {
  generatedAt: string;
  dataThrough: string;
  historyStart: string;
  days: { date: string; horizon: number; holiday: string | null; ramadan: boolean }[];
  series: RapidKlSeries[];
  track: TrackEntry[];
  trackLong?: TrackEntry[];
  /** How the checked forecasts did, by how many days ahead they were made. `bias` is forecast / actual - 1 (negative = too low). */
  live?: { daysAhead: number; days: number; wape: number; bias: number; inRange: number | null }[];
  /** The small shift applied to the first days of the network forecast, from the last week's misses. */
  adjustment?: { applied: boolean; reason?: string; medianMiss?: number; daysUsed?: number };
  design?: string;
  modelOrigin?: string;
  backtest: { period: string[]; trees: number; testRows: number; network: Accuracy; lines: Accuracy; stations: Accuracy; networkByHorizon: { days: number; model: number; usual: number }[] };
  source: string;
};

// Published every evening by .github/workflows/rapidkl-forecast.yml as a file on the repository's "forecast-data" release.
const REMOTE = process.env.RAPIDKL_FORECAST_URL || "https://github.com/VincentTeo1116/portfolio/releases/download/forecast-data/rapidkl-forecast.json";

function looksValid(data: unknown): data is RapidKlForecast {
  const d = data as RapidKlForecast;
  return !!d && typeof d.dataThrough === "string" && Array.isArray(d.days) && d.days.length > 0 && Array.isArray(d.series) && d.series.some((s) => s.id === "ALL");
}

/** The newest forecast available: the daily published file when it can be fetched and is newer, otherwise the copy shipped with the site. */
export async function getRapidKlForecast(): Promise<RapidKlForecast> {
  const bundled = seed as RapidKlForecast;
  try {
    const res = await fetch(REMOTE, { next: { revalidate: 600 }, signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const remote: unknown = await res.json();
      if (looksValid(remote) && remote.dataThrough >= bundled.dataThrough) return remote;
    }
  } catch {}
  return bundled;
}
