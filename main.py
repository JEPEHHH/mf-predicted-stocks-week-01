"""Sandbox entrypoint for predicted-stocks-week-01 (program/v1, Python 3.13, stdlib only).

Copy PREDICTED.json from the repository root (/bot) into /output/PREDICTED.json.

The competition sandbox runs offline with env_secrets: false. This entrypoint only
copies the bind receipt file. Live trading happens on the entrant's own machine using
the python/ or node/ runners, which talk to api.predicted.gg with CT_API_KEY.
"""
from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path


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

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
