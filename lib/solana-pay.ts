import { PublicKey } from '@solana/web3.js'

export interface ParsedScanInput {
  kind: 'solana-pay' | 'address' | 'unknown'
  raw: string
  recipient?: string
  amount?: number
  splToken?: string
  label?: string
  message?: string
  memo?: string
}

export const WRAPPED_SOL_MINT = 'So11111111111111111111111111111111111111112'
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

export function isValidSolanaAddress(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed.length < 32 || trimmed.length > 44) return false
  try {
    new PublicKey(trimmed)
    return true
  } catch {
    return false
  }
}

/**
 * Parses a Solana Pay URI (`solana:<recipient>?amount=...&spl-token=...`),
 * a raw Solana address/token mint, or a Solscan/Birdeye/GeckoTerminal token URL.
 */
export function parseScanInput(rawInput: string): ParsedScanInput {
  const raw = rawInput.trim()
  if (!raw) {
    return { kind: 'unknown', raw }
  }

  // 1. Solana Pay URI: solana:<recipient>?amount=...&spl-token=...
  if (raw.toLowerCase().startsWith('solana:')) {
    const withoutScheme = raw.slice('solana:'.length)
    const [addressPart, queryPart] = withoutScheme.split('?')
    const recipient = addressPart?.trim()
    if (!recipient || !isValidSolanaAddress(recipient)) {
      return { kind: 'unknown', raw }
    }

    const params = new URLSearchParams(queryPart ?? '')
    const amountStr = params.get('amount')
    const parsedAmount = amountStr ? Number(amountStr) : undefined
    const splTokenParam = params.get('spl-token')?.trim()

    return {
      kind: 'solana-pay',
      raw,
      recipient,
      amount: parsedAmount !== undefined && Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : undefined,
      splToken: splTokenParam && isValidSolanaAddress(splTokenParam) ? splTokenParam : undefined,
      label: params.get('label') ?? undefined,
      message: params.get('message') ?? undefined,
      memo: params.get('memo') ?? undefined,
    }
  }

  // 2. Direct base58 address or SPL token mint
  if (isValidSolanaAddress(raw)) {
    return {
      kind: 'address',
      raw,
      splToken: raw,
    }
  }

  // 3. Extract Solana address from explorer / DEX URLs (geckoterminal, solscan, dexscreener, jup.ag)
  const base58Match = raw.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/g)
  if (base58Match) {
    for (const candidate of base58Match) {
      if (isValidSolanaAddress(candidate)) {
        return {
          kind: 'address',
          raw,
          splToken: candidate,
        }
      }
    }
  }

  return { kind: 'unknown', raw }
}

export function buildSolanaPayUri(input: {
  recipient: string
  amount?: number
  splToken?: string
  label?: string
  message?: string
}): string {
  const params = new URLSearchParams()
  if (input.amount && input.amount > 0) {
    params.set('amount', String(input.amount))
  }
  if (input.splToken && input.splToken !== WRAPPED_SOL_MINT) {
    params.set('spl-token', input.splToken)
  }
  if (input.label) {
    params.set('label', input.label)
  }
  if (input.message) {
    params.set('message', input.message)
  }
  const qs = params.toString()
  return qs ? `solana:${input.recipient}?${qs}` : `solana:${input.recipient}`
}

export interface DemoQrPreset {
  id: string
  badge: string
  title: string
  subtitle: string
  payload: string
}

export const DEMO_QR_PRESETS: DemoQrPreset[] = [
  {
    id: 'sol-pay-safe',
    badge: 'SOLANA PAY',
    title: 'Seeker Cafe — 0.05 SOL',
    subtitle: 'Safe native SOL payment QR',
    payload:
      'solana:7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU?amount=0.05&label=Seeker%20Cafe&message=Espresso%20%2B%20Croissant',
  },
  {
    id: 'jup-mint',
    badge: 'BLUE-CHIP SPL',
    title: 'Jupiter (JUP) Token Check',
    subtitle: 'High-liquidity Solana SPL mint',
    payload: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  },
  {
    id: 'bonk-pay',
    badge: 'SPL PAY',
    title: 'BONK Tip — 100,000 BONK',
    subtitle: 'Solana Pay SPL token request',
    payload:
      'solana:7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU?amount=100000&spl-token=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263&label=Creator%20Tip',
  },
  {
    id: 'wif-mint',
    badge: 'VOLATILE',
    title: 'dogwifhat (WIF) Mint',
    subtitle: 'Meme token volatility check',
    payload: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
  },
]
