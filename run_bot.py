
#!/usr/bin/env python3
"""Run the predicted stocks bot with price feed."""

import os
import subprocess
import sys
import time

# Start price feed server
print("Starting price feed server...")
price_feed = subprocess.Popen(
    [sys.executable, "python/price_feed.py"],
    cwd="/tmp/mf-predicted-work",
    stdout=subprocess.PIPE,
    stderr=subprocess.STDOUT
)

time.sleep(2)  # Wait for server to start

# Set up environment
env = os.environ.copy()
env["CT_API_KEY"] = open("/tmp/predicted_key.txt").read().strip().split(":")[1]
env["RACE_COMMIT8"] = "e8df2d9c"  # Our commit SHA first 8 chars
env["PRICE_FEED_URL"] = "http://127.0.0.1:8765/{symbol}"
env["TRADE_SYMBOLS"] = "SPY,AAPL,NVDA"
env["POLL_INTERVAL_SEC"] = "30"  # Fast polling during market hours
env["MAX_POSITION_FRAC"] = "0.15"
env["ONCE"] = "0"  # Run continuously

print(f"Starting bot with:")
print(f"  CT_API_KEY: {'*' * 20}...")
print(f"  RACE_COMMIT8: {env['RACE_COMMIT8']}")
print(f"  PRICE_FEED_URL: {env['PRICE_FEED_URL']}")
print(f"  TRADE_SYMBOLS: {env['TRADE_SYMBOLS']}")

# Run the bot
bot = subprocess.Popen(
    [sys.executable, "python/main.py"],
    cwd="/tmp/mf-predicted-work",
    env=env,
    stdout=sys.stdout,
    stderr=sys.stderr
)

try:
    bot.wait()
finally:
    price_feed.terminate()
