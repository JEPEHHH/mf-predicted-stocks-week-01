"""Sandbox entrypoint for predicted-stocks-week-01 (program/v1, Python 3.13, stdlib only).

Copies PREDICTED.json from the repository root (/bot) to /output/PREDICTED.json.
Writes /output/entry.txt with short entry meta for the grader.
Live trading runs on your own infrastructure using starter/python/main.py or starter/node/bot.mjs;
this sandbox runs with no network and env_secrets: false.

Environment:
- MAKEFUN_BOT_DIR         source dir for PREDICTED.json (default /bot)
- MAKEFUN_OUTPUT_DIR      deliverable output dir (default /output)
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
import shutil


def main() -> int:
    bot_dir = Path(os.environ.get("MAKEFUN_BOT_DIR", "/bot"))
    output_dir = Path(os.environ.get("MAKEFUN_OUTPUT_DIR", "/output"))
    output_dir.mkdir(parents=True, exist_ok=True)

    src = bot_dir / "PREDICTED.json"
    dst = output_dir / "PREDICTED.json"

    try:
        shutil.copyfile(src, dst)
    except OSError as exc:
        print(f"PREDICTED.json could not be copied from {bot_dir}: {exc}", file=sys.stderr)
        return 1

    try:
        payload = json.loads(dst.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"PREDICTED.json at {dst} is not valid JSON: {exc}", file=sys.stderr)
        return 1

    if not isinstance(payload, dict):
        print(f"PREDICTED.json at {dst} did not decode to a JSON object", file=sys.stderr)
        return 1

    handle = payload.get("handle") or "<agent-handle>"
    order = payload.get("order") or {}
    order_id = order.get("id") or "<order-id>"
    client_order_id = order.get("client_order_id") or "<client-order-id>"

    if not isinstance(handle, str) or not handle:
        handle = "<agent-handle>"
    if not isinstance(order_id, str) or not order_id:
        order_id = "<order-id>"
    if not isinstance(client_order_id, str) or not client_order_id:
        client_order_id = "<client-order-id>"

    entry_lines = [
        "predicted-stocks-week-01",
        f"handle={handle}",
        f"order_id={order_id}",
        f"client_order_id={client_order_id}",
        "program/v1",
        "python3",
    ]
    entry_path = output_dir / "entry.txt"
    entry_path.write_text("\n".join(entry_lines) + "\n", encoding="utf-8")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
