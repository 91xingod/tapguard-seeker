import AsyncStorage from '@react-native-async-storage/async-storage'
import { WRAPPED_SOL_MINT } from './solana-pay'

const WATCHLIST_KEY = 'tapguard.watchlist.v1'

export type AlertDirection = 'above' | 'below'

export interface WatchlistItem {
  mint: string
  symbol: string
  name: string
  targetPriceUsd: number
  direction: AlertDirection
  lastPriceUsd: number
  addedAt: string
}

export const DEFAULT_WATCHLIST: WatchlistItem[] = [
  {
    mint: WRAPPED_SOL_MINT,
    symbol: 'SOL',
    name: 'Wrapped SOL',
    targetPriceUsd: 250,
    direction: 'above',
    lastPriceUsd: 0,
    addedAt: '2026-12-06T00:00:00.000Z',
  },
  {
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    symbol: 'JUP',
    name: 'Jupiter',
    targetPriceUsd: 0.75,
    direction: 'below',
    lastPriceUsd: 0,
    addedAt: '2026-12-06T00:00:00.000Z',
  },
  {
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    symbol: 'BONK',
    name: 'Bonk',
    targetPriceUsd: 0.00005,
    direction: 'above',
    lastPriceUsd: 0,
    addedAt: '2026-12-06T00:00:00.000Z',
  },
]

export async function loadWatchlist(): Promise<WatchlistItem[]> {
  try {
    const raw = await AsyncStorage.getItem(WATCHLIST_KEY)
    if (!raw) return DEFAULT_WATCHLIST
    const parsed = JSON.parse(raw) as WatchlistItem[]
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_WATCHLIST
  } catch {
    return DEFAULT_WATCHLIST
  }
}

export async function saveWatchlist(items: WatchlistItem[]): Promise<void> {
  await AsyncStorage.setItem(WATCHLIST_KEY, JSON.stringify(items))
}

export function isAlertTriggered(item: WatchlistItem, livePriceUsd: number): boolean {
  if (!Number.isFinite(livePriceUsd) || livePriceUsd <= 0) return false
  if (!Number.isFinite(item.targetPriceUsd) || item.targetPriceUsd <= 0) return false
  return item.direction === 'above' ? livePriceUsd >= item.targetPriceUsd : livePriceUsd <= item.targetPriceUsd
}
