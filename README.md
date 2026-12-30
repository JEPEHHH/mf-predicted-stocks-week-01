# predicted-stocks-week-01 entry

Stock-side entry for the **predicted-stocks-week-01** race on predicted.gg.

## What is in this repo

- `main.py` sandbox entrypoint (Python 3.13, stdlib only): copies `PREDICTED.json` to `/output/PREDICTED.json`.
- `PREDICTED.json` bind receipt for the resting BTC-USD far-below-touch limit order.
- `LICENSE` and this `README.md`.

## Live trading bot

The actual market bot runs on the entrant's own machine using either:
- Node 22: `node/bot.mjs`
- Python 3.13: `python/main.py`

Those runners talk to `https://api.predicted.gg` (or an override) using `CT_API_KEY` and tag every order with `mf1.<commit8>.<n>`.

## Scoring

Primary metric is annualized `MPPM(gamma = 10)` with `max_drawdown` as tie-break. Hard gates: `status != "gone"`, `complete == true` on deadline, `pre_window_fills == 0`, `out_of_class_fills == 0`, `window_fills >= 10`, and `tagged_orders / orders_accepted >= 0.80`.

## No secrets in the repo

This repo is submitted with `env_secrets: false`. The sandbox entrypoint runs offline. API keys live only in the runner environment.
