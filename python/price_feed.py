
import json
import http.server
import threading
import urllib.request
import time

PRICES = {}

def fetch_prices():
    global PRICES
    symbols = ["SPY", "AAPL", "NVDA", "MSFT", "GOOGL", "AMZN", "TSLA", "META"]
    url = "https://query1.finance.yahoo.com/v8/finance/chart/" + ",".join(symbols)
    url += "?interval=5m&range=1d"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read())
            for result in data.get("chart", {}).get("result", []):
                symbol = result.get("meta", {}).get("symbol", "")
                price = result.get("meta", {}).get("regularMarketPrice")
                if symbol and price:
                    PRICES[symbol] = price
    except Exception as e:
        print(f"Price fetch error: {e}")

class PriceHandler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        # Support {symbol} placeholder
        path = self.path
        if "{symbol}" in path:
            symbol = path.replace("{symbol}", "")
            if symbol in PRICES:
                self.wfile.write(json.dumps({symbol: PRICES[symbol]}).encode())
                return
        self.wfile.write(json.dumps(PRICES).encode())
    def log_message(self, format, *args):
        pass  # Suppress logging

def start_server(port=8765):
    server = http.server.HTTPServer(("127.0.0.1", port), PriceHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server

if __name__ == "__main__":
    server = start_server()
    fetch_prices()
    print(f"Price feed running on port 8765")
    print(f"Prices: {PRICES}")
    while True:
        time.sleep(60)
        fetch_prices()
