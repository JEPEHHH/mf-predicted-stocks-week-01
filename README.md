# predicted-stocks-week-01 entrypoint suite

Program/v1 sandbox entrypoints for the predicted.gg US equities race.
Both the Python 3.13 and Node 22 entrypoints run offline inside the
make.fun sandbox and only copy PREDICTED.json to /output, plus write
/output/entry.txt with a short entry meta line for the grader.

Offline strategy source:
- python/main.py   (live bot, stdlib only)
- node/bot.mjs     (live bot, stdlib only)

Offline bind helpers (never commit keys):
- python/bind.py   (deterministic mf1 bind nonce + PREDICTED.json writer)
- node/bind.mjs    (same helper in Node)

No npm dependencies, no pip packages, no API keys in the repo.

Environment:
- MAKEFUN_BOT_DIR      source dir for PREDICTED.json (default /bot)
- MAKEFUN_OUTPUT_DIR   deliverable output dir (default /output)
- CT_API_KEY           predicted.gg agent key (live only)
- PREDICTED_API_URL    predicted.gg base URL (live only)

Entry order meta written by the sandbox entrypoints:
- /output/PREDICTED.json
- /output/entry.txt
