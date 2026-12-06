import { atom } from 'nanostores'
import { Platform } from 'react-native'
import { createMMKV } from 'react-native-mmkv'
import type { WatchlistToken } from './guard-types'

const storage = createMMKV({ id: 'seekerguard-store' })

const PROXY_KEY = 'proxy_base_url'
const WATCHLIST_KEY = 'watchlist_tokens'

// On Android emulator, 10.0.2.2 reaches host machine localhost (or use adb reverse tcp:8787 tcp:8787)
export const DEFAULT_PROXY_URL =
  process.env.EXPO_PUBLIC_PROXY_URL ||
  (Platform.OS === 'android' ? 'http://10.0.2.2:8787' : 'http://localhost:8787')

const DEFAULT_WATCHLIST: WatchlistToken[] = [
  {
    address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    symbol: 'BONK',
    name: 'Bonk',
    addedAt: new Date().toISOString(),
  },
  {
    address: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    symbol: 'JUP',
    name: 'Jupiter',
    addedAt: new Date().toISOString(),
  },
]

function loadWatchlist(): WatchlistToken[] {
  try {
    const raw = storage.getString(WATCHLIST_KEY)
    if (!raw) return DEFAULT_WATCHLIST
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : DEFAULT_WATCHLIST
  } catch {
    return DEFAULT_WATCHLIST
  }
}

export const $proxyUrl = atom<string>(storage.getString(PROXY_KEY) || DEFAULT_PROXY_URL)
export const $watchlist = atom<WatchlistToken[]>(loadWatchlist())
export const $pendingScanMint = atom<string | null>(null)

export function setProxyUrl(url: string) {
  const clean = url.trim().replace(/\/+$/, '') || DEFAULT_PROXY_URL
  storage.set(PROXY_KEY, clean)
  $proxyUrl.set(clean)
}

export function addToWatchlist(token: WatchlistToken) {
  const current = $watchlist.get()
  if (current.some((t) => t.address === token.address)) return
  const next = [token, ...current].slice(0, 20)
  storage.set(WATCHLIST_KEY, JSON.stringify(next))
  $watchlist.set(next)
}

export function removeFromWatchlist(address: string) {
  const next = $watchlist.get().filter((t) => t.address !== address)
  storage.set(WATCHLIST_KEY, JSON.stringify(next))
  $watchlist.set(next)
}
