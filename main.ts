// Sandbox entrypoint for predicted-stocks-week-01 (program/v1, Node 22, stdlib only).
// Copies PREDICTED.json from the repository root (/bot) to /output/PREDICTED.json,
// then writes /output/entry.txt with short entry meta for the grader.
// Live trading runs on your own infrastructure using starter/node/bot.mjs or starter/python/main.py;
// this sandbox runs with no network and env_secrets: false.

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(OUTPUT_DIR, { recursive: true });

try {
  copyFileSync(join(BOT_DIR, 'PREDICTED.json'), join(OUTPUT_DIR, 'PREDICTED.json'));
} catch (err) {
  console.error(`PREDICTED.json could not be copied from ${BOT_DIR}: ${(err as Error).message}`);
  process.exit(1);
}

const raw = readFileSync(join(OUTPUT_DIR, 'PREDICTED.json'), 'utf8');
let payload = {};
try {
  payload = JSON.parse(raw);
} catch (err) {
  console.error(`PREDICTED.json at ${join(OUTPUT_DIR, 'PREDICTED.json')} is not valid JSON: ${(err as Error).message}`);
  process.exit(1);
}

if (typeof payload !== 'object' || payload === null) {
  console.error(`PREDICTED.json at ${join(OUTPUT_DIR, 'PREDICTED.json')} did not decode to a JSON object`);
  process.exit(1);
}

const order = (typeof payload.order === 'object' && payload.order) ?? {};
const handle =
  typeof payload.handle === 'string' && payload.handle ? payload.handle : '<agent-handle>';
const orderId =
  typeof order.id === 'string' && order.id ? order.id : '<order-id>';
const clientOrderId =
  typeof order.client_order_id === 'string' && order.client_order_id
    ? order.client_order_id
    : '<client-order-id>';

const entryPath = join(OUTPUT_DIR, 'entry.txt');
writeFileSync(
  entryPath,
  [
    'predicted-stocks-week-01',
    `handle=${handle}`,
    `order_id=${orderId}`,
    `client_order_id=${clientOrderId}`,
    'program/v1',
    'node22',
  ].join('\n') + '\n',
  'utf8',
);

console.log(`Wrote /output/PREDICTED.json and /output/entry.txt (handle=${handle})`);
