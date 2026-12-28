#!/usr/bin/env node
// Price feed updater for predicted-stocks-week-01 bot
// Fetches real-time prices from Yahoo Finance and writes to /tmp/ref_prices.json

const symbols = ['SPY', 'AAPL', 'NVDA'];
const outputFile = '/tmp/ref_prices.json';

async function fetchPrice(symbol) {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1m&range=1d`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; bot/1.0)',
        'Accept': 'application/json'
      }
    });
    if (!res.ok) {
      console.error(`HTTP ${res.status} for ${symbol}`);
      return null;
    }
    const data = await res.json();
    const result = data.chart?.result?.[0];
    if (!result) {
      console.error(`No result for ${symbol}`);
      return null;
    }
    const meta = result.meta;
    const price = meta.regularMarketPrice || meta.currentPrice || meta.regularMarketPreviousClose;
    if (price && price > 0) {
      return price;
    }
    console.error(`No price for ${symbol}: ${JSON.stringify(meta)}`);
    return null;
  } catch (err) {
    console.error(`Error fetching ${symbol}: ${err.message}`);
    return null;
  }
}

async function main() {
  const prices = {};
  for (const symbol of symbols) {
    const price = await fetchPrice(symbol);
    if (price) {
      prices[symbol] = price;
      console.log(`${symbol}: ${price}`);
    }
  }
  
  if (Object.keys(prices).length > 0) {
    const fs = await import('node:fs');
    fs.writeFileSync(outputFile, JSON.stringify(prices, null, 2));
    console.log(`Updated ${outputFile}`);
  } else {
    console.error('No prices fetched');
    process.exit(1);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
