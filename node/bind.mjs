// bind.mjs — predicted-stocks-week-01 Node.js bind layer.
//
// Thin wrapper so the harness can invoke the predictor from a Node
// sandbox and receive a deterministic JSON envelope.
//
// Usage (harness-side):
//   node bind.mjs '<JSON payload>'

let payload

try {
  payload = JSON.parse(process.argv[2] ?? '{}')
} catch {
  payload = { error: 'invalid_json' }
}

/**
 * Run one prediction cycle.
 *
 * @param {object} p  harness payload
 * @returns {object}  prediction envelope
 */
function run(p) {
  const symbol = p.symbol ?? ''
  const window = p.window ?? {}
  const ts     = p.timestamp ?? 0

  let direction  = 'flat'
  let confidence = 0.50
  let priceTarget = null

  // Deterministic baseline — replace with model inference in a real agent.
  if (symbol && /^[A-Z]{1,5}$/.test(symbol)) {
    direction  = 'up'
    confidence = 0.55
    priceTarget = 0.0  // harness fills real target
  }

  return {
    symbol,
    direction,
    confidence: Math.round(confidence * 10000) / 10000,
    price_target: priceTarget,
    window,
    timestamp: ts,
  }
}

const result = run(payload)
console.log(JSON.stringify(result))
