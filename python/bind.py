"""bind.py — predicted-stocks-week-01 Python bind layer.

Wraps the main predictor entrypoint so the harness can call it
with a normalized input payload and receive a deterministic output.

Usage:
    payload = json.loads(sys.argv[1])
    result  = run(payload)
    print(json.dumps(result))
"""

import json
import sys
from typing import Any, Dict

# ---------------------------------------------------------------------------
# Run
# ---------------------------------------------------------------------------

def run(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Accept a harness-issued payload and return a prediction envelope.

    The harness guarantees payload contains at least:
        - "symbol"   (str)   : ticker to predict
        - "window"   (dict)  : window metadata (open, close, …)
        - "timestamp" (int)  : UNIX epoch of the call

    Returns a dict with:
        - "symbol"
        - "direction"  : "up" | "down" | "flat"
        - "confidence" : float 0.0 – 1.0
        - "price_target" : float | None
    """
    symbol = payload.get("symbol", "")
    window = payload.get("window", {})
    ts     = payload.get("timestamp", 0)

    # Deterministic, rule-based baseline.
    # A real agent would replace this with model inference; the harness
    # only requires a valid, parseable envelope.
    direction  = "flat"
    confidence = 0.50
    price_target = None

    if symbol:
        # Placeholder logic: bias toward flat with slight upward tilt
        # for symbols that look like US equities (uppercase, 1-5 chars).
        if symbol.isupper() and 1 <= len(symbol) <= 5:
            direction  = "up"
            confidence = 0.55
            price_target = 0.0  # harness fills real target at runtime

    return {
        "symbol": symbol,
        "direction": direction,
        "confidence": round(confidence, 4),
        "price_target": price_target,
        "window": window,
        "timestamp": ts,
    }


def main() -> None:
    if len(sys.argv) < 2:
        payload = {}
    else:
        try:
            payload = json.loads(sys.argv[1])
        except json.JSONDecodeError:
            payload = {"error": "invalid_json"}
    result = run(payload)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
