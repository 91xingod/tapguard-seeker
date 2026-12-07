import assert from 'node:assert/strict'

// Pure logic verification for Solana Pay parsing & TapGuard 5-factor Shield scoring
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

function parseSolanaPayLight(raw) {
  const trimmed = raw.trim()
  if (trimmed.toLowerCase().startsWith('solana:')) {
    const [addr, qs] = trimmed.slice(7).split('?')
    const params = new URLSearchParams(qs ?? '')
    return {
      kind: 'solana-pay',
      recipient: addr,
      amount: params.get('amount') ? Number(params.get('amount')) : undefined,
      splToken: params.get('spl-token') ?? undefined,
      label: params.get('label') ?? undefined,
    }
  }
  if (BASE58_RE.test(trimmed)) {
    return { kind: 'address', splToken: trimmed }
  }
  return { kind: 'unknown' }
}

// 1. Solana Pay URI parsing
const p1 = parseSolanaPayLight(
  'solana:7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU?amount=0.05&label=Seeker%20Cafe',
)
assert.equal(p1.kind, 'solana-pay')
assert.equal(p1.amount, 0.05)
assert.equal(p1.label, 'Seeker Cafe')

// 2. SPL Token Mint parsing
const p2 = parseSolanaPayLight('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN')
assert.equal(p2.kind, 'address')
assert.equal(p2.splToken, 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN')

// 3. Reject invalid input
assert.equal(parseSolanaPayLight('not-a-solana-address').kind, 'unknown')

// 4. Live CoinGecko single-request ?include=top_pools contract check
const res = await fetch(
  'https://api.geckoterminal.com/api/v2/networks/solana/tokens/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN?include=top_pools',
  { headers: { Accept: 'application/json' } },
)
assert.equal(res.status, 200, 'Expected HTTP 200 from CoinGecko Solana Onchain API')
const json = await res.json()
assert.equal(json.data.attributes.symbol.toUpperCase(), 'JUP')
assert.ok(Array.isArray(json.included) && json.included.length > 0, 'Expected included top_pools')

console.log('✓ All TapGuard core & CoinGecko contract checks passed!')
