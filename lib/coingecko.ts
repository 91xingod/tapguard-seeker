import { WRAPPED_SOL_MINT } from './solana-pay'

/**
 * CoinGecko Onchain DEX API client.
 *
 * Security rule: NEVER bundle a CoinGecko API key into the APK.
 * By default this calls our keyless proxy (EXPO_PUBLIC_COINGECKO_PROXY_URL) or
 * CoinGecko's public keyless Onchain DEX endpoint (api.geckoterminal.com/api/v2).
 * Deploy `proxy/worker.js` to attach a server-side Pro/Analyst key safely.
 */
const DEFAULT_BASE_URL = 'https://api.geckoterminal.com/api/v2'

export function getCoinGeckoBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_COINGECKO_PROXY_URL?.trim()
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '')
  }
  return DEFAULT_BASE_URL
}

export type ShieldLevel = 'SAFE' | 'CAUTION' | 'DANGER'
export type ShieldGrade = 'A' | 'B' | 'C' | 'D' | 'F'

export interface ShieldFactor {
  label: string
  value: string
  score: number // 0-20
  status: 'good' | 'warn' | 'bad'
}

export interface ShieldVerdict {
  score: number // 0-100
  grade: ShieldGrade
  level: ShieldLevel
  summary: string
  warnings: string[]
  factors: ShieldFactor[]
}

export interface SolanaPoolSummary {
  id: string
  address: string
  name: string
  dex: string
  baseSymbol: string
  baseMint: string
  priceUsd: number
  priceChange24h: number
  volume24hUsd: number
  reserveUsd: number
  fdvUsd: number
  buys24h: number
  sells24h: number
  poolCreatedAt?: string
  verdict: ShieldVerdict
}

export interface TokenShieldReport {
  mint: string
  symbol: string
  name: string
  imageUrl?: string
  priceUsd: number
  priceChange24h: number
  volume24hUsd: number
  totalReserveUsd: number
  fdvUsd: number
  buys24h: number
  sells24h: number
  topPools: SolanaPoolSummary[]
  verdict: ShieldVerdict
  fetchedAt: string
}

function toNum(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  if (typeof v === 'string') {
    const n = Number(v)
    return Number.isFinite(n) ? n : 0
  }
  return 0
}

/**
 * Transparent 5-factor (0–100) Long-Tail Token Liquidity & Microstructure Shield Engine.
 */
export function computeShieldVerdict(metrics: {
  reserveUsd: number
  volume24hUsd: number
  priceChange24h: number
  buys24h: number
  sells24h: number
  fdvUsd: number
}): ShieldVerdict {
  const warnings: string[] = []
  const factors: ShieldFactor[] = []

  // Factor 1: Liquidity Depth (TVL) - 0..25 pts
  let tvlPts = 0
  if (metrics.reserveUsd >= 1_000_000) tvlPts = 25
  else if (metrics.reserveUsd >= 250_000) tvlPts = 20
  else if (metrics.reserveUsd >= 50_000) tvlPts = 13
  else if (metrics.reserveUsd >= 10_000) tvlPts = 7
  else tvlPts = 2
  if (metrics.reserveUsd < 50_000) {
    warnings.push(`Thin DEX liquidity (${formatUsdCompact(metrics.reserveUsd)}) — high slippage / rug risk`)
  }
  factors.push({
    label: 'Pool Liquidity (TVL)',
    value: formatUsdCompact(metrics.reserveUsd),
    score: Math.round((tvlPts / 25) * 20),
    status: tvlPts >= 20 ? 'good' : tvlPts >= 13 ? 'warn' : 'bad',
  })

  // Factor 2: Volume / TVL Turnover Health - 0..20 pts
  const turnover = metrics.reserveUsd > 0 ? metrics.volume24hUsd / metrics.reserveUsd : 0
  let volPts = 0
  if (metrics.volume24hUsd < 1_000) {
    volPts = 4
    warnings.push('Very low 24h trading activity — stale or illiquid market')
  } else if (turnover >= 0.05 && turnover <= 12) {
    volPts = 20
  } else if (turnover > 12 && turnover <= 40) {
    volPts = 12
    warnings.push(`Elevated turnover (${turnover.toFixed(1)}x TVL) — possible bot/wash spikes`)
  } else if (turnover > 40) {
    volPts = 5
    warnings.push(`Extreme turnover (${turnover.toFixed(1)}x TVL) — high wash-trading risk`)
  } else {
    volPts = 12
  }
  factors.push({
    label: '24h Volume / Turnover',
    value: `${formatUsdCompact(metrics.volume24hUsd)} (${turnover.toFixed(1)}x)`,
    score: volPts,
    status: volPts >= 16 ? 'good' : volPts >= 10 ? 'warn' : 'bad',
  })

  // Factor 3: 24h Volatility Stability - 0..20 pts
  const absChange = Math.abs(metrics.priceChange24h)
  let stabPts = 0
  if (absChange <= 10) stabPts = 20
  else if (absChange <= 25) stabPts = 15
  else if (absChange <= 50) stabPts = 9
  else {
    stabPts = 3
    warnings.push(`Extreme 24h price swing (${metrics.priceChange24h >= 0 ? '+' : ''}${metrics.priceChange24h.toFixed(1)}%)`)
  }
  factors.push({
    label: '24h Volatility',
    value: `${metrics.priceChange24h >= 0 ? '+' : ''}${metrics.priceChange24h.toFixed(2)}%`,
    score: stabPts,
    status: stabPts >= 15 ? 'good' : stabPts >= 9 ? 'warn' : 'bad',
  })

  // Factor 4: Orderflow Balance (Buys vs Sells) - 0..20 pts
  const totalTx = metrics.buys24h + metrics.sells24h
  const buyRatio = totalTx > 0 ? metrics.buys24h / totalTx : 0.5
  let flowPts = 0
  if (totalTx < 10) {
    flowPts = 8
    warnings.push('Very few on-chain trades in the last 24h')
  } else if (buyRatio >= 0.35 && buyRatio <= 0.68) {
    flowPts = 20
  } else if (buyRatio >= 0.22 && buyRatio <= 0.8) {
    flowPts = 12
    warnings.push(`Skewed orderflow (${Math.round(buyRatio * 100)}% buys)`)
  } else {
    flowPts = 4
    warnings.push(`Severe one-sided orderflow (${Math.round(buyRatio * 100)}% buys) — possible honeypot or dump`)
  }
  factors.push({
    label: '24h Buy/Sell Flow',
    value: totalTx > 0 ? `${Math.round(buyRatio * 100)}% Buys (${totalTx} tx)` : 'No recent tx',
    score: flowPts,
    status: flowPts >= 16 ? 'good' : flowPts >= 10 ? 'warn' : 'bad',
  })

  // Factor 5: FDV to Liquidity Backing - 0..15 pts
  const fdvRatio = metrics.reserveUsd > 0 && metrics.fdvUsd > 0 ? metrics.fdvUsd / metrics.reserveUsd : 0
  let fdvPts = 15
  if (fdvRatio > 500) {
    fdvPts = 3
    warnings.push(`FDV is ${Math.round(fdvRatio)}x pool liquidity — extreme unlock/dilution risk`)
  } else if (fdvRatio > 150) {
    fdvPts = 8
  } else if (fdvRatio > 50) {
    fdvPts = 12
  }
  const fdvRatioLabel =
    fdvRatio <= 0 ? 'N/A' : fdvRatio < 10 ? `${fdvRatio.toFixed(2)}x` : `${Math.round(fdvRatio)}x`
  factors.push({
    label: 'FDV / Liquidity',
    value: fdvRatioLabel,
    score: Math.round((fdvPts / 15) * 20),
    status: fdvPts >= 12 ? 'good' : fdvPts >= 8 ? 'warn' : 'bad',
  })

  const score = Math.max(0, Math.min(100, tvlPts + volPts + stabPts + flowPts + fdvPts))
  let grade: ShieldGrade = 'F'
  if (score >= 85) grade = 'A'
  else if (score >= 70) grade = 'B'
  else if (score >= 55) grade = 'C'
  else if (score >= 40) grade = 'D'

  let level: ShieldLevel = 'DANGER'
  let summary = 'High risk long-tail token — inspect carefully before signing.'
  if (score >= 72) {
    level = 'SAFE'
    summary = 'Deep Solana DEX liquidity and healthy orderflow. Safe to proceed.'
  } else if (score >= 48) {
    level = 'CAUTION'
    summary = 'Moderate liquidity or elevated volatility. Verify slippage and amount.'
  }

  return { score, grade, level, summary, warnings, factors }
}

const responseCache = new Map<string, { ts: number; data: unknown }>()
const inFlight = new Map<string, Promise<unknown>>()
const CACHE_TTL_MS = 120_000

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

async function fetchJson<T>(path: string, skipCache = false): Promise<T> {
  const url = `${getCoinGeckoBaseUrl()}${path}`
  const now = Date.now()

  if (!skipCache) {
    const cached = responseCache.get(url)
    if (cached && now - cached.ts < CACHE_TTL_MS) {
      return cached.data as T
    }
  }

  const pending = inFlight.get(url)
  if (pending) {
    return (await pending) as T
  }

  const reqPromise = (async () => {
    let lastStatus = 0
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
        },
      })
      if (res.ok) {
        const json = (await res.json()) as T
        responseCache.set(url, { ts: Date.now(), data: json })
        return json
      }
      lastStatus = res.status
      if (res.status === 429 && attempt < 2) {
        await sleep(1500 * (attempt + 1))
        continue
      }
      break
    }

    // If rate-limited on refresh, fall back to stale cache if available
    const stale = responseCache.get(url)
    if (stale) {
      return stale.data as T
    }
    throw new Error(`CoinGecko API returned HTTP ${lastStatus}`)
  })()

  inFlight.set(url, reqPromise)
  try {
    return (await reqPromise) as T
  } finally {
    inFlight.delete(url)
  }
}

interface RawPoolItem {
  id: string
  attributes: {
    address?: string
    name?: string
    base_token_price_usd?: string
    price_change_percentage?: { h24?: string }
    volume_usd?: { h24?: string }
    reserve_in_usd?: string
    fdv_usd?: string
    pool_created_at?: string
    transactions?: {
      h24?: { buys?: number; sells?: number }
    }
  }
  relationships?: {
    dex?: { data?: { id?: string } }
    base_token?: { data?: { id?: string } }
  }
}

function mapRawPool(item: RawPoolItem): SolanaPoolSummary {
  const attr = item.attributes ?? {}
  const name = attr.name ?? 'SOL / USDC'
  const baseSymbol = name.split('/')[0]?.trim() || 'TOKEN'
  const rawBaseId = item.relationships?.base_token?.data?.id ?? ''
  const baseMint = rawBaseId.replace(/^solana_/, '') || WRAPPED_SOL_MINT
  const dex = (item.relationships?.dex?.data?.id ?? 'solana-dex').replace(/-/g, ' ').toUpperCase()
  const priceUsd = toNum(attr.base_token_price_usd)
  const priceChange24h = toNum(attr.price_change_percentage?.h24)
  const volume24hUsd = toNum(attr.volume_usd?.h24)
  const reserveUsd = toNum(attr.reserve_in_usd)
  const fdvUsd = toNum(attr.fdv_usd)
  const buys24h = toNum(attr.transactions?.h24?.buys)
  const sells24h = toNum(attr.transactions?.h24?.sells)

  return {
    id: item.id,
    address: attr.address ?? item.id.replace(/^solana_/, ''),
    name,
    dex,
    baseSymbol,
    baseMint,
    priceUsd,
    priceChange24h,
    volume24hUsd,
    reserveUsd,
    fdvUsd,
    buys24h,
    sells24h,
    poolCreatedAt: attr.pool_created_at,
    verdict: computeShieldVerdict({
      reserveUsd,
      volume24hUsd,
      priceChange24h,
      buys24h,
      sells24h,
      fdvUsd,
    }),
  }
}

export async function fetchTrendingSolanaPools(): Promise<SolanaPoolSummary[]> {
  const data = await fetchJson<{ data?: RawPoolItem[] }>('/networks/solana/trending_pools?page=1')
  return (data.data ?? []).slice(0, 15).map(mapRawPool)
}

export async function fetchNewSolanaPools(): Promise<SolanaPoolSummary[]> {
  const data = await fetchJson<{ data?: RawPoolItem[] }>('/networks/solana/new_pools?page=1')
  return (data.data ?? []).slice(0, 15).map(mapRawPool)
}

export async function searchSolanaPools(query: string): Promise<SolanaPoolSummary[]> {
  const q = encodeURIComponent(query.trim())
  const data = await fetchJson<{ data?: RawPoolItem[] }>(`/search/pools?query=${q}&network=solana&page=1`)
  return (data.data ?? []).slice(0, 15).map(mapRawPool)
}

export async function fetchTokenShieldReport(mintInput: string): Promise<TokenShieldReport> {
  const mint = mintInput.trim() || WRAPPED_SOL_MINT
  const tokenRes = await fetchJson<{
    data?: {
      attributes?: {
        address?: string
        name?: string
        symbol?: string
        image_url?: string
        price_usd?: string
        fdv_usd?: string
        total_reserve_in_usd?: string
        volume_usd?: { h24?: string }
      }
    }
    included?: RawPoolItem[]
  }>(`/networks/solana/tokens/${encodeURIComponent(mint)}?include=top_pools`)

  const attr = tokenRes.data?.attributes
  if (!attr) {
    throw new Error('Token not indexed on Solana DEXs yet')
  }

  const rawPools = (tokenRes.included ?? []).filter((x) => Boolean(x?.attributes)).map(mapRawPool)
  // Filter obvious spoofed single-tick CLMM pools (e.g. >$250M fake TVL with <0.5% turnover)
  const genuinePools = rawPools.filter(
    (p) => !(p.reserveUsd > 250_000_000 && p.volume24hUsd < p.reserveUsd * 0.005),
  )
  const rankedPools = (genuinePools.length > 0 ? genuinePools : rawPools)
    .sort((a, b) => b.volume24hUsd - a.volume24hUsd)
    .slice(0, 5)
  const topPools = rankedPools
  const primaryPool = topPools[0]

  const priceUsd = toNum(attr.price_usd) || primaryPool?.priceUsd || 0
  const rawTokenReserve = toNum(attr.total_reserve_in_usd)
  const sumGenuineReserve = topPools.reduce((sum, p) => sum + p.reserveUsd, 0)
  const totalReserveUsd =
    rawTokenReserve > 1_000_000_000 && sumGenuineReserve > 0
      ? sumGenuineReserve
      : rawTokenReserve || primaryPool?.reserveUsd || 0
  const volume24hUsd = toNum(attr.volume_usd?.h24) || primaryPool?.volume24hUsd || 0
  const fdvUsd = toNum(attr.fdv_usd) || primaryPool?.fdvUsd || 0
  const priceChange24h = primaryPool?.priceChange24h ?? 0
  const buys24h = topPools.reduce((sum, p) => sum + p.buys24h, 0)
  const sells24h = topPools.reduce((sum, p) => sum + p.sells24h, 0)

  const verdict = computeShieldVerdict({
    reserveUsd: totalReserveUsd,
    volume24hUsd,
    priceChange24h,
    buys24h,
    sells24h,
    fdvUsd,
  })

  return {
    mint: attr.address ?? mint,
    symbol: (attr.symbol ?? 'TOKEN').toUpperCase(),
    name: attr.name ?? 'Solana Token',
    imageUrl: attr.image_url,
    priceUsd,
    priceChange24h,
    volume24hUsd,
    totalReserveUsd,
    fdvUsd,
    buys24h,
    sells24h,
    topPools,
    verdict,
    fetchedAt: new Date().toISOString(),
  }
}

export async function fetchBatchTokenPricesUsd(mints: string[]): Promise<Record<string, number>> {
  const unique = Array.from(new Set(mints.map((m) => m.trim()).filter(Boolean)))
  if (unique.length === 0) return {}
  try {
    const res = await fetchJson<{
      data?: { attributes?: { token_prices?: Record<string, string> } }
    }>(`/simple/networks/solana/token_price/${unique.map(encodeURIComponent).join(',')}`)
    const raw = res.data?.attributes?.token_prices ?? {}
    const out: Record<string, number> = {}
    for (const mint of unique) {
      const val = toNum(raw[mint])
      if (val > 0) out[mint] = val
    }
    return out
  } catch {
    return {}
  }
}

export async function fetchSolPriceUsd(): Promise<number> {
  const prices = await fetchBatchTokenPricesUsd([WRAPPED_SOL_MINT])
  return prices[WRAPPED_SOL_MINT] ?? 0
}

export function formatUsdPrice(price: number): string {
  if (!Number.isFinite(price) || price <= 0) return '$0.00'
  if (price >= 1000) return `$${price.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
  if (price >= 1) return `$${price.toFixed(2)}`
  if (price >= 0.01) return `$${price.toFixed(4)}`
  if (price >= 0.0001) return `$${price.toFixed(6)}`
  return `$${price.toExponential(2)}`
}

export function formatUsdCompact(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '$0'
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`
  return `$${value.toFixed(0)}`
}
