"""In-memory request limits. Run a single worker: with several, each keeps its own counts and every limit multiplies."""
import ipaddress
import math
import threading
import time
from collections import deque

from fastapi import HTTPException, Request

from src.config import Config

_lock = threading.Lock()
_hits: dict[str, deque[float]] = {}
_windows: dict[str, float] = {}  # each key's own window, so the clean-up never drops a daily counter while tidying minute ones
_MAX_KEYS = 10_000
_PROTECTED = "global:"  # site-wide counters are never evicted to make room


def client_ip(request: Request) -> str:
    """Best guess at the real caller: Cloudflare's CF-Connecting-IP, else the last X-Forwarded-For entry, which can't be forged."""
    cloudflare = request.headers.get("cf-connecting-ip")
    if cloudflare:
        return cloudflare.strip()
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[-1].strip()
    return request.client.host if request.client else "unknown"


def caller_key(ip: str) -> str:
    """An IPv6 caller usually controls a whole /64, so the block counts as one caller; unidentified callers share one bucket."""
    text = (ip or "unknown").strip()[:64] or "unknown"
    try:
        address = ipaddress.ip_address(text)
    except ValueError:
        return text
    if isinstance(address, ipaddress.IPv6Address):
        if address.ipv4_mapped:
            return str(address.ipv4_mapped)
        return str(ipaddress.ip_network(f"{address}/64", strict=False).network_address) + "/64"
    return str(address)


def _prune(key: str, window_s: float, now: float) -> deque[float]:
    queue = _hits.get(key)
    if queue is None:
        queue = _hits[key] = deque()
    _windows[key] = window_s
    while queue and queue[0] <= now - window_s:
        queue.popleft()
    return queue


def _sweep(now: float) -> None:
    """Call with the lock held: drops expired keys, then the ones heard from longest ago. Site-wide counters are kept."""
    for key in [k for k, q in _hits.items() if not q or q[-1] <= now - _windows.get(k, 0)]:
        _hits.pop(key, None)
        _windows.pop(key, None)
    target = int(_MAX_KEYS * 0.9)
    if len(_hits) > target:
        oldest_first = sorted((k for k in _hits if not k.startswith(_PROTECTED)), key=lambda k: _hits[k][-1])
        for key in oldest_first[: len(_hits) - target]:
            _hits.pop(key, None)
            _windows.pop(key, None)


def _wait(queue: deque[float], limit: int, window_s: float, now: float) -> int:
    return max(1, int(queue[0] + window_s - now) + 1) if len(queue) >= limit else 0


def retry_after(key: str, limit: int, window_s: float, now: float | None = None) -> int:
    """Records one hit; returns 0 when allowed, otherwise the seconds until the oldest hit leaves the window."""
    return take([(key, limit, window_s)], now)[0]


def take(rules: list[tuple[str, int, float]], now: float | None = None) -> tuple[int, str | None]:
    """All-or-nothing for several (key, limit, window seconds) rules: a hit is recorded only when every rule allows it."""
    now = time.monotonic() if now is None else now
    active = [(key, limit, window) for key, limit, window in rules if limit > 0]
    with _lock:
        if len(_hits) > _MAX_KEYS:
            _sweep(now)
        queues = [_prune(key, window, now) for key, _, window in active]
        for (key, limit, window), queue in zip(active, queues):
            wait = _wait(queue, limit, window, now)
            if wait:
                return wait, key
        for queue in queues:
            queue.append(now)
        return 0, None


def used(key: str, window_s: float, now: float | None = None) -> int:
    """How many hits are currently counted under a key (for logs and tests); records nothing."""
    now = time.monotonic() if now is None else now
    with _lock:
        return sum(1 for t in _hits.get(key, ()) if t > now - window_s)


def owner_first_name() -> str:
    return (Config.OWNER_NAME or "").split()[0] if (Config.OWNER_NAME or "").strip() else "the site owner"


def _about(wait_s: int) -> str:
    minutes = max(1, math.ceil(wait_s / 60))
    if minutes < 90:
        return f"about {minutes} minute{'s' if minutes != 1 else ''}"
    hours = math.ceil(minutes / 60)
    return f"about {hours} hours"


def limit_message(window_s: float, wait_s: int) -> str:
    if window_s <= 60:
        return "You're asking quite quickly. Please wait a minute and try again."
    contact = f"If it's urgent, the contact form on this site reaches {owner_first_name()} directly."
    if window_s <= 3600:
        return f"You've reached this assistant's hourly limit. Please try again in {_about(wait_s)}. {contact}"
    return f"You've reached this assistant's daily limit. Please try again in {_about(wait_s)}. {contact}"


def limiter(name: str, *rules: tuple[int, int]):
    """FastAPI dependency: rules are (max requests, window seconds) pairs that must all hold; 0 or less skips one."""

    def check(request: Request) -> None:
        caller = caller_key(client_ip(request))
        for limit, window in rules:
            if limit <= 0:
                continue
            wait = retry_after(f"{name}:{window}:{caller}", limit, window)
            if wait:
                raise HTTPException(status_code=429, detail=limit_message(window, wait), headers={"Retry-After": str(wait)})

    return check


def reset() -> None:
    with _lock:
        _hits.clear()
        _windows.clear()
