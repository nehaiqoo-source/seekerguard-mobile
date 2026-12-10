export interface RiskFlag {
  code: string
  title: string
  detail: string
  severity?: 'critical' | 'high' | 'medium'
}

export interface TokenAuditReport {
  address: string
  verdict: 'SAFE' | 'CAUTION' | 'DANGER'
  riskScore: number
  recommendation: string
  token: {
    name: string
    symbol: string
    imageUrl: string | null
    coingeckoId: string | null
    priceUsd: number | null
    fdvUsd: number | null
    marketCapUsd: number | null
    totalReserveUsd: number | null
    volume24hUsd: number | null
    priceChange24h: number | null
    gtScore: number | null
    gtDetails?: Record<string, number>
    topPool: {
      address: string
      name: string
      dex: string
      reserveUsd: number
      volume24hUsd: number
      priceChange24h: number
    } | null
  }
  holders: {
    top5Pct: number | null
    top10Pct: number | null
    topHoldersPreview: Array<{
      address: string
      label: string | null
      percentage: number
    }>
  }
  sparkline?: Array<{ t: number; price: number }>
  activity: {
    recentBuys: number
    recentSells: number
    liquidityRemovalsCount: number
    removedLiquidityUsd: number
  }
  redFlags: RiskFlag[]
  warnings: RiskFlag[]
  greenFlags: RiskFlag[]
  attribution: string
  checkedAt: string
}

export interface WalletAuditReport {
  address: string
  totalValueUsd: number
  totalHoldings: number
  suspiciousCount: number
  dustCount: number
  hygieneScore: number
  holdings: Array<{
    address: string
    symbol: string
    name: string
    tokenType: string
    balance: string | null
    priceUsd: number | null
    valueUsd: number | null
    status: 'CLEAN' | 'DUST' | 'SUSPICIOUS'
    reason: string
  }>
  attribution: string
  checkedAt: string
}

export interface WatchlistToken {
  address: string
  symbol: string
  name: string
  addedAt: string
  lastRiskScore?: number
}

export interface WatchlistCheckResponse {
  tokens: Array<{
    address: string
    priceUsd: number | null
    change24h: number | null
    reserveUsd: number | null
    alertTriggered: boolean
    alertReasons: string[]
  }>
  alerts: Array<{
    address: string
    alertReasons: string[]
  }>
  attribution: string
  checkedAt: string
}

export interface NewPoolItem {
  poolAddress: string
  mint: string
  name: string
  dex: string
  reserveUsd: number
  volume24h: number
  change24h: number
  createdAt: string
  quickRisk: 'HIGH' | 'MEDIUM' | 'LOW'
}

export interface RadarPulseResponse {
  trending: NewPoolItem[]
  topVolume: NewPoolItem[]
  newPools: NewPoolItem[]
  totalTopVolumeUsd: number
  dexDominance: Array<{ dex: string; volumeUsd: number; sharePct: number }>
  attribution: string
  checkedAt: string
}
