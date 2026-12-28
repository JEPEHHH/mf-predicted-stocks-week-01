// Live stock trading bot starter for predicted-stocks-week-01 (Node 22+, stdlib only).
// Runs on your own machine/server across the five NYSE trading sessions, tagging every order
// with client_order_id "mf1.<commit8>.<n>" for repo-to-tape attribution.
//
// Uses real predicted.gg OpenAPI endpoints only: GET /v1/account, GET /v1/positions,
// and POST /v1/orders (with required asset_class="stock" and time_in_force="day").
// Because predicted.gg serves no market data feed (Decision 4), plug in your own external
// market price feed via PRICE_FEED_URL, REFERENCE_PRICES, or REFERENCE_PRICE (or replace
// resolveMarketPrice below).
//
// Required environment variables (never commit keys):
//   PREDICTED_API_URL or CT_API_URL  Base URL of the predicted.gg API (default "https://api.predicted.gg")
//   CT_API_KEY                       API key for your bound predicted.gg agent
//   RACE_COMMIT8                     First 8 hex chars of your submitted git commit SHA
// Optional environment variables:
//   TRADE_SYMBOLS                    Comma-separated symbols (default "SPY,AAPL,NVDA")
//   PRICE_FEED_URL                   External JSON price endpoint (supports "{symbol}" placeholder)
//   REFERENCE_PRICES                 JSON map or "SYM=PRICE,..." caller-supplied prices
//   REFERENCE_PRICE                  Single-symbol fallback reference price
//   POLL_INTERVAL_SEC                Seconds between strategy ticks (default "300")
//   MAX_POSITION_FRAC                Max equity fraction per symbol (default "0.15", tuned for MPPM gamma=10)
//   ONCE                             Set to "1" to run a single evaluation cycle and exit

import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

const COMMIT8_RE = /^[0-9a-f]{8}$/i;
const ASSET_CLASS = 'stock';
const TIME_IN_FORCE = 'day';

function requiredEnv(names) {
  for (const name of names) {
    const val = process.env[name]?.trim();
    if (val) return val;
  }
  throw new Error(`Missing required environment variable: ${names.join(' or ')}`);
}

async function apiJson(baseUrl, apiKey, path, init = {}) {
  const url = `${baseUrl.replace(/\/+$/, '')}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
      ...(init.headers ?? {}),
    },
  });
  const body = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${path}: ${body.slice(0, 400)}`);
  }
  return JSON.parse(body);
}

function parseReferencePrices() {
  const out = new Map();
  // Otherwise try environment variable
  const raw = process.env.REFERENCE_PRICES?.trim();
  if (raw) {
    if (raw.startsWith('{')) {
      const parsed = JSON.parse(raw);
      for (const [k, v] of Object.entries(parsed)) {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) out.set(k.trim(), n);
      }
    } else {
      for (const pair of raw.split(',')) {
        const [sym, val] = pair.split('=');
        const n = Number(val);
        if (sym?.trim() && Number.isFinite(n) && n > 0) out.set(sym.trim(), n);
      }
    }
    if (out.size > 0) return out;
  }
  // Fallback: read bot.config.json
  try {
    const cfg = JSON.parse(readFileSync(resolve('bot.config.json'), 'utf8'));
    if (cfg.reference_prices && typeof cfg.reference_prices === 'object') {
      for (const [k, v] of Object.entries(cfg.reference_prices)) {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) out.set(k.trim(), n);
      }
    }
  } catch (_) { /* config file not found or invalid - skip */ }
  return out;
}

/**
 * Read a caller-supplied or external market price for `symbol`.
 * predicted.gg intentionally sends no market quotes; replace this function with your own market data source.
 */
async function resolveMarketPrice(state, symbol, position) {
  if (state.priceFeedUrl) {
    const url = state.priceFeedUrl.includes('{symbol}')
      ? state.priceFeedUrl.replaceAll('{symbol}', encodeURIComponent(symbol))
      : state.priceFeedUrl;
    const res = await fetch(url, { headers: { accept: 'application/json' } });
    if (!res.ok) {
      throw new Error(`External price feed HTTP ${res.status} for ${symbol}`);
    }
    const doc = await res.json();
    const candidate = Number(doc?.[symbol] ?? doc?.mid ?? doc?.last ?? doc?.price ?? doc?.bid);
    if (Number.isFinite(candidate) && candidate > 0) return candidate;
  }
  // Dynamic fallback: read from /tmp/ref_prices.json on each call
  try {
    const fs = await import('node:fs');
    const raw = fs.readFileSync('/tmp/ref_prices.json', 'utf8');
    const prices = JSON.parse(raw);
    const dynPrice = Number(prices[symbol]);
    if (Number.isFinite(dynPrice) && dynPrice > 0) return dynPrice;
  } catch (_) { /* file not found or invalid - skip */ }
  const refMapPrice = state.referencePrices.get(symbol);
  if (Number.isFinite(refMapPrice) && refMapPrice > 0) return refMapPrice;
  if (Number.isFinite(state.referencePrice) && state.referencePrice > 0) return state.referencePrice;
  if (position && Number.isFinite(position.markPrice) && position.markPrice > 0) return position.markPrice;
  return null;
}

/** Simple short-vs-long moving-average momentum signal with conservative risk sizing for MPPM(gamma=10). */
function computeSignal(closes) {
  if (closes.length < 12) return 0;
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const fast = mean(closes.slice(-4));
  const slow = mean(closes.slice(-12));
  const diff = (fast - slow) / slow;
  if (diff > 0.004) return 1;
  if (diff < -0.004) return -1;
  return 0;
}

async function step(state) {
  const [account, posList] = await Promise.all([
    apiJson(state.baseUrl, state.apiKey, '/v1/account'),
    apiJson(state.baseUrl, state.apiKey, '/v1/positions'),
  ]);
  const equity = Number(account.equity ?? 0);
  if (!Number.isFinite(equity) || equity <= 0) {
    throw new Error('Account equity unavailable or non-positive');
  }
  const positions = new Map(
    (posList.items ?? []).map((p) => [
      String(p.symbol),
      {
        qty: Number(p.qty ?? 0),
        markPrice: p.mark_price != null ? Number(p.mark_price) : null,
      },
    ]),
  );

  for (const symbol of state.symbols) {
    const pos = positions.get(symbol) ?? { qty: 0, markPrice: null };
    const price = await resolveMarketPrice(state, symbol, pos);
    console.log("DEBUG price=" + price + " refMap=" + state.referencePrices.get(symbol) + " size=" + state.referencePrices.size + " sym=" + symbol);
    if (price === null) {
      console.warn(`[${new Date().toISOString()}] no external price for ${symbol}; set PRICE_FEED_URL or REFERENCE_PRICES`);
      continue;
    }

    const hist = state.history.get(symbol) ?? [];
    hist.push(price);
    if (hist.length > 32) hist.shift();
    state.history.set(symbol, hist);

    const signal = computeSignal(hist);
    const currentValue = pos.qty * price;
    const targetNotional = signal > 0 ? equity * state.maxPosFrac : 0;
    const deltaNotional = targetNotional - currentValue;
    console.log("DEBUG trade_check: sym=" + symbol + " histLen=" + hist.length + " signal=" + signal + " equity=" + equity + " curVal=" + currentValue + " target=" + targetNotional + " delta=" + deltaNotional + " threshold=" + (equity * 0.01));
    if (Math.abs(deltaNotional) < equity * 0.01) { console.log("DEBUG skipping: delta too small"); continue; }

    state.seq += 1;
    const clientOrderId = `mf1.${state.commit8}.${state.seq}`;
    let orderRequest;
    if (deltaNotional > 0) {
      orderRequest = {
        client_order_id: clientOrderId,
        symbol,
        asset_class: ASSET_CLASS,
        side: 'buy',
        type: 'market',
        notional: deltaNotional.toFixed(2),
        time_in_force: TIME_IN_FORCE,
      };
    } else {
      const sellQty = Math.min(pos.qty, Math.abs(deltaNotional) / price);
      if (!(sellQty > 0)) continue;
      orderRequest = {
        client_order_id: clientOrderId,
        symbol,
        asset_class: ASSET_CLASS,
        side: 'sell',
        type: 'market',
        qty: sellQty.toFixed(6),
        time_in_force: TIME_IN_FORCE,
      };
    }

    const accepted = await apiJson(state.baseUrl, state.apiKey, '/v1/orders', {
      method: 'POST',
      body: JSON.stringify(orderRequest),
    });
    const orderStatus = accepted.order?.status ?? 'accepted';
    const orderId = accepted.receipt?.order_id ?? accepted.order?.id ?? '';
    const sizeDesc = orderRequest.notional ? `$${orderRequest.notional}` : orderRequest.qty;
    console.log(`[${new Date().toISOString()}] ${orderRequest.side} ${sizeDesc} ${symbol} id=${clientOrderId} order=${orderId} status=${orderStatus}`);
    console.log(`DEBUG placed order: symbol=${symbol} side=${orderRequest.side} qty=${orderRequest.qty} notional=${orderRequest.notional} limit=${orderRequest.limitPrice}`);
  }
}

async function main() {
  const baseUrl = process.env.PREDICTED_API_URL?.trim() || process.env.CT_API_URL?.trim() || 'https://api.predicted.gg';
  const apiKey = requiredEnv(['CT_API_KEY']);
  const commit8 = requiredEnv(['RACE_COMMIT8']).toLowerCase();
  if (!COMMIT8_RE.test(commit8)) {
    throw new Error('RACE_COMMIT8 must be exactly 8 hex characters from your submitted commit SHA');
  }
  const symbols = (process.env.TRADE_SYMBOLS ?? 'SPY,AAPL,NVDA')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const pollSec = Math.max(10, Number(process.env.POLL_INTERVAL_SEC ?? '300'));
  const maxPosFrac = Math.min(0.25, Math.max(0.01, Number(process.env.MAX_POSITION_FRAC ?? '0.15')));
  const priceFeedUrl = process.env.PRICE_FEED_URL?.trim() || '';
  const referencePrices = parseReferencePrices();
  const refSingle = Number(process.env.REFERENCE_PRICE ?? '');
  const referencePrice = Number.isFinite(refSingle) && refSingle > 0 ? refSingle : null;
  const runOnce = process.env.ONCE === '1';

  const seqOffset = Number(process.env.SEQ_OFFSET ?? '0');
  const state = {
    baseUrl,
    apiKey,
    commit8,
    symbols,
    maxPosFrac,
    priceFeedUrl,
    referencePrices,
    referencePrice,
    seq: seqOffset,
    history: new Map(),
  };
  console.log(`Starting predicted-stocks-week-01 bot (asset_class=${ASSET_CLASS}, tif=${TIME_IN_FORCE}, symbols=${symbols.join(',')}, commit8=${commit8}, maxPosFrac=${maxPosFrac})`);

  while (true) {
    try {
      await step(state);
    } catch (err) {
      console.error(`[${new Date().toISOString()}] cycle error: ${err.message}`);
    }
    if (runOnce) break;
    await new Promise((r) => setTimeout(r, pollSec * 1000));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
