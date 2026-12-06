/**
 * TapGuard CoinGecko Keyless Proxy + SIWS Nonce Issuer (Cloudflare Worker)
 *
 * Security design:
 * - Keeps COINGECKO_API_KEY strictly in server-side Worker Secrets (never in the Android APK).
 * - Adds 30s edge caching and strict path allowlisting for Solana Onchain DEX endpoints.
 * - Issues server-generated single-use SIWS nonces for Seeker Genesis Token (SGT) verification.
 */

const ALLOWED_PREFIXES = [
  '/networks/solana/trending_pools',
  '/networks/solana/new_pools',
  '/networks/solana/tokens/',
  '/search/pools',
  '/simple/networks/solana/token_price/',
]

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  }
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() })
    }

    const url = new URL(request.url)

    // Health check
    if (url.pathname === '/health') {
      return new Response(
        JSON.stringify({ ok: true, service: 'tapguard-coingecko-proxy', hasProKey: Boolean(env?.COINGECKO_API_KEY) }),
        { headers: { 'Content-Type': 'application/json', ...corsHeaders() } },
      )
    }

    // Server-side SIWS nonce issuer for Seeker Genesis Token (SGT) verification
    if (url.pathname === '/api/siws/nonce' && request.method === 'POST') {
      const issuedAt = new Date()
      const bytes = new Uint8Array(16)
      crypto.getRandomValues(bytes)
      const nonce = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

      const payload = {
        chainId: 'solana:mainnet',
        domain: url.host,
        expirationTime: new Date(issuedAt.getTime() + 300_000).toISOString(),
        issuedAt: issuedAt.toISOString(),
        nonce,
        statement: 'Sign in to TapGuard to verify Solana Mobile Seeker ownership',
        uri: `https://${url.host}`,
        version: '1',
      }
      return new Response(JSON.stringify(payload), {
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      })
    }

    // Allowlisted CoinGecko Onchain DEX proxy
    const isAllowed = ALLOWED_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
    if (!isAllowed) {
      return new Response(JSON.stringify({ error: 'Endpoint not allowlisted' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      })
    }

    const hasKey = Boolean(env?.COINGECKO_API_KEY)
    const upstreamBase = hasKey
      ? 'https://pro-api.coingecko.com/api/v3/onchain'
      : 'https://api.geckoterminal.com/api/v2'

    const upstreamUrl = `${upstreamBase}${url.pathname}${url.search}`
    const headers = { Accept: 'application/json' }
    if (hasKey) {
      headers['x-cg-pro-api-key'] = env.COINGECKO_API_KEY
    }

    const upstreamRes = await fetch(upstreamUrl, {
      headers,
      cf: { cacheTtl: 30, cacheEverything: true },
    })

    const body = await upstreamRes.text()
    return new Response(body, {
      status: upstreamRes.status,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=30',
        'X-Powered-By': 'TapGuard-CoinGecko-Proxy',
        ...corsHeaders(),
      },
    })
  },
}
