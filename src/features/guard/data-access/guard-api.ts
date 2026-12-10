import type {
  NewPoolItem,
  RadarPulseResponse,
  TokenAuditReport,
  WalletAuditReport,
  WatchlistCheckResponse,
} from './guard-types'
import { $proxyUrl } from './guard-store'

const BASE58_RE = /[1-9A-HJ-NP-Za-km-z]{32,44}/

/**
 * Extracts a Solana mint or wallet address from:
 * - Raw base58 mint address
 * - Solana Pay QR URI (solana:<recipient>?spl-token=<mint>&amount=...)
 * - Explorer / Birdeye / DexScreener / Pump.fun URLs
 */
export function parseScannedPayload(raw: string): {
  mint: string | null
  recipient: string | null
  kind: 'solana-pay' | 'mint' | 'unknown'
} {
  const trimmed = raw.trim()
  if (!trimmed) return { mint: null, recipient: null, kind: 'unknown' }

  if (trimmed.toLowerCase().startsWith('solana:')) {
    try {
      const withoutScheme = trimmed.slice(7)
      const [recipientPart, queryPart] = withoutScheme.split('?')
      const params = new URLSearchParams(queryPart || '')
      const splToken = params.get('spl-token')
      const mintMatch = splToken?.match(BASE58_RE)?.[0] || null
      const recipientMatch = recipientPart?.match(BASE58_RE)?.[0] || null
      return {
        mint: mintMatch || recipientMatch,
        recipient: recipientMatch,
        kind: 'solana-pay',
      }
    } catch {
      // fall through
    }
  }

  const match = trimmed.match(BASE58_RE)
  if (match) {
    return { mint: match[0], recipient: null, kind: 'mint' }
  }

  return { mint: null, recipient: null, kind: 'unknown' }
}

async function fetchJson<T>(path: string): Promise<T> {
  const base = $proxyUrl.get()
  const res = await fetch(`${base}${path}`)
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(body?.error || `Proxy error (${res.status})`)
  }
  return body as T
}

export function fetchTokenAudit(address: string): Promise<TokenAuditReport> {
  return fetchJson<TokenAuditReport>(`/api/audit/token/${encodeURIComponent(address)}`)
}

export function fetchWalletAudit(address: string): Promise<WalletAuditReport> {
  return fetchJson<WalletAuditReport>(`/api/audit/wallet/${encodeURIComponent(address)}`)
}

export function fetchWatchlistCheck(addresses: string[]): Promise<WatchlistCheckResponse> {
  return fetchJson<WatchlistCheckResponse>(
    `/api/watchlist/check?addresses=${encodeURIComponent(addresses.join(','))}`
  )
}

export function fetchNewPoolsRadar(): Promise<{ pools: NewPoolItem[]; attribution: string; checkedAt: string }> {
  return fetchJson('/api/radar/new-pools')
}

export function fetchRadarPulse(): Promise<RadarPulseResponse> {
  return fetchJson('/api/radar/pulse')
}

export function fetchProxyHealth(): Promise<{
  ok: boolean
  coingeckoConfigured: boolean
  mode: string
}> {
  return fetchJson('/health')
}
