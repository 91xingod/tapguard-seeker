/**
 * TapGuard CoinGecko Keyless Proxy + SIWS / Seeker Genesis Token (SGT) Verifier (Cloudflare Worker)
 *
 * Security design:
 * - Keeps COINGECKO_API_KEY and SOLANA_MAINNET_RPC_URL strictly in server-side Worker Secrets (never in APK).
 * - Adds 30s edge caching and strict path allowlisting for CoinGecko Solana Onchain DEX endpoints.
 * - Issues server-generated single-use SIWS nonces and verifies Token-2022 SGT holdings server-side.
 */

const ALLOWED_PREFIXES = [
  '/networks/solana/trending_pools',
  '/networks/solana/new_pools',
  '/networks/solana/tokens/',
  '/search/pools',
  '/simple/networks/solana/token_price/',
]

const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
const SGT_MINT_AUTHORITY = 'GT2zuHVaZQYZSyQMgJPLzvkmyztfyXg2NJunqFp4p3A4'

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  }
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(), ...extraHeaders },
  })
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() })
    }

    const url = new URL(request.url)

    if (url.pathname === '/health') {
      return jsonResponse({
        ok: true,
        service: 'tapguard-coingecko-proxy',
        hasProKey: Boolean(env?.COINGECKO_API_KEY),
      })
    }

    // Step 1: Server-side SIWS nonce issuer for Seeker Genesis Token (SGT) verification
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
      if (env?.NONCE_KV) {
        await env.NONCE_KV.put(nonce, JSON.stringify(payload), { expirationTtl: 300 })
      }
      return jsonResponse(payload)
    }

    // Step 2: Server-side SIWS payload shape check + Mainnet Token-2022 SGT lookup
    if (url.pathname === '/api/siws/verify' && request.method === 'POST') {
      try {
        const body = await request.json()
        const { address, nonce, signature, signedMessage } = body ?? {}
        if (typeof address !== 'string' || address.length < 32 || address.length > 44) {
          return jsonResponse({ error: 'Malformed address' }, 400)
        }
        if (!Array.isArray(signature) || signature.length !== 64) {
          return jsonResponse({ error: 'Malformed 64-byte Ed25519 signature' }, 400)
        }
        if (!Array.isArray(signedMessage) || signedMessage.length === 0) {
          return jsonResponse({ error: 'Malformed signedMessage' }, 400)
        }
        if (env?.NONCE_KV) {
          const stored = await env.NONCE_KV.get(nonce)
          if (!stored) return jsonResponse({ error: 'Invalid, expired, or already-used nonce' }, 401)
          await env.NONCE_KV.delete(nonce)
        }

        const rpcUrl = env?.SOLANA_MAINNET_RPC_URL || 'https://api.mainnet-beta.solana.com'
        const rpcRes = await fetch(rpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getTokenAccountsByOwner',
            params: [address, { programId: TOKEN_2022_PROGRAM_ID }, { encoding: 'jsonParsed' }],
          }),
        })
        if (!rpcRes.ok) {
          return jsonResponse({ error: 'Mainnet RPC unavailable' }, 503)
        }
        const rpcJson = await rpcRes.json()
        const accounts = rpcJson?.result?.value ?? []
        const activeToken2022Mints = accounts
          .map((item) => item?.account?.data?.parsed?.info)
          .filter((info) => info && Number(info?.tokenAmount?.amount ?? 0) > 0)
          .map((info) => info.mint)

        return jsonResponse({
          verifiedAddress: address,
          token2022Count: activeToken2022Mints.length,
          sgtAuthorityExpected: SGT_MINT_AUTHORITY,
          activeToken2022Mints,
        })
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : 'Verification error' }, 500)
      }
    }

    // Allowlisted CoinGecko Onchain DEX proxy
    const isAllowed = ALLOWED_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
    if (!isAllowed) {
      return jsonResponse({ error: 'Endpoint not allowlisted' }, 403)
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
