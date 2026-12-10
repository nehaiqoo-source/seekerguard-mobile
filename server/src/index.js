import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import { fetchCoinGecko, getApiConfig } from './coingecko.js'
import { analyzeTokenRisk } from './riskEngine.js'

const app = express()
app.use(cors())
app.use(express.json())

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

app.get('/health', (_req, res) => {
  const { hasKey, plan } = getApiConfig()
  res.json({
    ok: true,
    service: 'seekerguard-proxy',
    coingeckoConfigured: hasKey,
    mode: hasKey ? `coingecko-${plan}` : 'geckoterminal-public-fallback',
    attribution: 'Data powered by CoinGecko API',
  })
})

/**
 * Full Token Security, Rug-Pull & Impersonator Audit
 * GET /api/audit/token/:address
 */
app.get('/api/audit/token/:address', async (req, res) => {
  const address = (req.params.address || '').trim()
  if (!BASE58_RE.test(address)) {
    return res.status(400).json({ error: 'Invalid Solana mint address (expected base58).' })
  }

  const [tokenDataRes, tokenInfoRes, topHoldersRes, tradesRes, ohlcvRes] = await Promise.all([
    fetchCoinGecko(
      `/onchain/networks/solana/tokens/${address}?include=top_pools&include_composition=true`,
      { ttlMs: 25_000 }
    ),
    fetchCoinGecko(`/onchain/networks/solana/tokens/${address}/info`, { ttlMs: 60_000 }),
    fetchCoinGecko(`/onchain/networks/solana/tokens/${address}/top_holders?holders=20`, {
      ttlMs: 60_000,
    }),
    fetchCoinGecko(`/onchain/networks/solana/tokens/${address}/trades`, { ttlMs: 20_000 }),
    fetchCoinGecko(`/onchain/networks/solana/tokens/${address}/ohlcv/hour?aggregate=1&limit=24`, {
      ttlMs: 60_000,
    }),
  ])

  if (!tokenDataRes.ok && !tokenInfoRes.ok) {
    return res.status(404).json({
      error: 'Token not found on Solana DEX pools yet. Treat unknown/unindexed mints with extreme caution.',
      address,
      verdict: 'DANGER',
      riskScore: 85,
      attribution: 'Data powered by CoinGecko API',
    })
  }

  // Optional Analyst+ liquidity_events check on top pool (PumpSwap / Meteora DAMM v2)
  let liquidityEventsData = null
  const topPool = Array.isArray(tokenDataRes.data?.included)
    ? tokenDataRes.data.included.find((i) => i.type === 'pool')
    : null
  const topPoolAddr = topPool?.attributes?.address || topPool?.id?.replace('solana_', '')
  if (topPoolAddr) {
    const liqRes = await fetchCoinGecko(
      `/onchain/networks/solana/pools/${topPoolAddr}/liquidity_events`,
      { ttlMs: 30_000 }
    )
    if (liqRes.ok) {
      liquidityEventsData = liqRes.data
    }
  }

  let ohlcvData = ohlcvRes.ok ? ohlcvRes.data : null
  if (!ohlcvData && topPoolAddr) {
    const poolOhlcv = await fetchCoinGecko(
      `/onchain/networks/solana/pools/${topPoolAddr}/ohlcv/hour?aggregate=1&limit=24`,
      { ttlMs: 60_000 }
    )
    if (poolOhlcv.ok) ohlcvData = poolOhlcv.data
  }

  const report = analyzeTokenRisk({
    address,
    tokenData: tokenDataRes.ok ? tokenDataRes.data : null,
    tokenInfo: tokenInfoRes.ok ? tokenInfoRes.data : null,
    topHolders: topHoldersRes.ok ? topHoldersRes.data : null,
    liquidityEvents: liquidityEventsData,
    trades: tradesRes.ok ? tradesRes.data : null,
    ohlcv: ohlcvData,
  })

  res.json({
    ...report,
    dataSources: {
      tokenData: tokenDataRes.ok ? tokenDataRes.source : 'unavailable',
      tokenInfo: tokenInfoRes.ok ? tokenInfoRes.source : 'unavailable',
      topHolders: topHoldersRes.ok ? topHoldersRes.source : 'analyst-only',
      trades: tradesRes.ok ? tradesRes.source : 'analyst-only',
      liquidityEvents: liquidityEventsData ? 'coingecko-analyst' : 'not-applicable',
    },
  })
})

/**
 * Connected Wallet Toxic / Scam Token Hygiene Audit
 * GET /api/audit/wallet/:address
 */
app.get('/api/audit/wallet/:address', async (req, res) => {
  const address = (req.params.address || '').trim()
  if (!BASE58_RE.test(address)) {
    return res.status(400).json({ error: 'Invalid Solana wallet address.' })
  }

  const balRes = await fetchCoinGecko(`/onchain/wallets/${address}/balances?networks=solana`, {
    ttlMs: 30_000,
  })

  if (!balRes.ok) {
    return res.status(balRes.status === 401 ? 401 : 502).json({
      error:
        balRes.status === 401
          ? 'Wallet Balances endpoint requires a CoinGecko Analyst+ API key in server/.env.'
          : 'Failed to fetch wallet balances from CoinGecko.',
      details: balRes.error,
    })
  }

  const attrs = balRes.data?.data?.attributes || {}
  const balances = Array.isArray(attrs.balances) ? attrs.balances : []

  const analyzed = balances.map((item) => {
    const priceUsd = item.price_usd !== null && item.price_usd !== undefined ? Number(item.price_usd) : null
    const valueUsd = item.value_usd !== null && item.value_usd !== undefined ? Number(item.value_usd) : null
    const isNative = item.token_type === 'native'
    const isUnpriced = !isNative && (priceUsd === null || priceUsd === 0)
    const isDustSpam = !isNative && valueUsd !== null && valueUsd > 0 && valueUsd < 0.05

    let status = 'CLEAN'
    let reason = 'Active market pricing found on CoinGecko.'
    if (isUnpriced) {
      status = 'SUSPICIOUS'
      reason = 'Unpriced or illiquid SPL token — common spam airdrop or dead rug-pull.'
    } else if (isDustSpam) {
      status = 'DUST'
      reason = 'Micro-dust balance (< $0.05) — could be an address-poisoning or phishing airdrop.'
    }

    return {
      address: item.address || 'So11111111111111111111111111111111111111112',
      symbol: item.symbol || 'UNKNOWN',
      name: item.name || 'Unknown SPL Token',
      tokenType: item.token_type,
      balance: item.balance,
      priceUsd,
      valueUsd,
      status,
      reason,
    }
  })

  const suspiciousCount = analyzed.filter((t) => t.status === 'SUSPICIOUS').length
  const dustCount = analyzed.filter((t) => t.status === 'DUST').length
  const hygieneScore = Math.max(0, 100 - suspiciousCount * 15 - dustCount * 5)

  res.json({
    address,
    totalValueUsd: Number(attrs.total_value_usd || 0),
    totalHoldings: analyzed.length,
    suspiciousCount,
    dustCount,
    hygieneScore,
    holdings: analyzed,
    attribution: 'Data powered by CoinGecko API',
    checkedAt: new Date().toISOString(),
  })
})

/**
 * Watchlist Live Crash & Liquidity Alert Poller
 * GET /api/watchlist/check?addresses=mint1,mint2
 */
app.get('/api/watchlist/check', async (req, res) => {
  const raw = String(req.query.addresses || '')
  const addresses = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => BASE58_RE.test(s))
    .slice(0, 20)

  if (addresses.length === 0) {
    return res.json({ tokens: [], alerts: [], attribution: 'Data powered by CoinGecko API' })
  }

  const priceRes = await fetchCoinGecko(
    `/onchain/simple/networks/solana/token_price/${addresses.join(',')}?include_24hr_price_change=true&include_total_reserve_in_usd=true`,
    { ttlMs: 15_000 }
  )

  if (!priceRes.ok) {
    return res.status(502).json({ error: 'Could not refresh watchlist prices', details: priceRes.error })
  }

  const attr = priceRes.data?.data?.attributes || {}
  const prices = attr.token_prices || {}
  const changes = attr.h24_price_change_percentage || {}
  const reserves = attr.total_reserve_in_usd || {}

  const tokens = addresses.map((addr) => {
    const priceUsd = prices[addr] ? Number(prices[addr]) : null
    const change24h = changes[addr] ? Number(changes[addr]) : null
    const reserveUsd = reserves[addr] ? Number(reserves[addr]) : null
    const alertReasons = []
    if (change24h !== null && change24h <= -15) {
      alertReasons.push(`Price plunged ${change24h.toFixed(1)}% in 24h`)
    }
    if (reserveUsd !== null && reserveUsd < 5_000) {
      alertReasons.push(`Liquidity critically low ($${Math.round(reserveUsd).toLocaleString()})`)
    }
    return {
      address: addr,
      priceUsd,
      change24h,
      reserveUsd,
      alertTriggered: alertReasons.length > 0,
      alertReasons,
    }
  })

  res.json({
    tokens,
    alerts: tokens.filter((t) => t.alertTriggered),
    attribution: 'Data powered by CoinGecko API',
    checkedAt: new Date().toISOString(),
  })
})

/**
 * Live Solana Trending + Top 24h Volume + New Pools + DEX Volume Dominance
 * GET /api/radar/pulse
 */
function mapPulsePool(p) {
  const a = p.attributes || {}
  const mint = (p.relationships?.base_token?.data?.id || '').replace('solana_', '')
  const dex = p.relationships?.dex?.data?.id || 'solana'
  const reserveUsd = Number(a.reserve_in_usd || 0)
  const volume24h = Number(a.volume_usd?.h24 || 0)
  const change24h = Number(a.price_change_percentage?.h24 || 0)
  const quickRisk = reserveUsd < 5_000 ? 'HIGH' : reserveUsd < 50_000 ? 'MEDIUM' : 'LOW'
  return {
    poolAddress: a.address || p.id,
    mint,
    name: a.name || 'Solana Pool',
    dex,
    reserveUsd,
    volume24h,
    change24h,
    createdAt: a.pool_created_at || '',
    quickRisk,
  }
}

app.get('/api/radar/pulse', async (_req, res) => {
  const [trendingRes, topVolRes, newRes] = await Promise.all([
    fetchCoinGecko('/onchain/networks/solana/trending_pools?page=1', { ttlMs: 30_000 }),
    fetchCoinGecko('/onchain/networks/solana/pools?sort=h24_volume_usd_desc&page=1', { ttlMs: 30_000 }),
    fetchCoinGecko('/onchain/networks/solana/new_pools?page=1', { ttlMs: 30_000 }),
  ])

  const trending = (trendingRes.ok ? trendingRes.data?.data || [] : []).slice(0, 10).map(mapPulsePool)
  const topVolume = (topVolRes.ok ? topVolRes.data?.data || [] : []).slice(0, 10).map(mapPulsePool)
  const newPools = (newRes.ok ? newRes.data?.data || [] : []).slice(0, 10).map(mapPulsePool)

  const dexTotals = {}
  let totalTopVolumeUsd = 0
  for (const p of topVolume) {
    dexTotals[p.dex] = (dexTotals[p.dex] || 0) + p.volume24h
    totalTopVolumeUsd += p.volume24h
  }
  const dexDominance = Object.entries(dexTotals)
    .map(([dex, volumeUsd]) => ({
      dex,
      volumeUsd,
      sharePct: totalTopVolumeUsd > 0 ? Number(((volumeUsd / totalTopVolumeUsd) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.volumeUsd - a.volumeUsd)
    .slice(0, 5)

  res.json({
    trending,
    topVolume,
    newPools,
    totalTopVolumeUsd,
    dexDominance,
    attribution: 'Data powered by CoinGecko API',
    checkedAt: new Date().toISOString(),
  })
})

/**
 * Live Solana New Pools Radar (for instant discovery & demo testing)
 * GET /api/radar/new-pools
 */
app.get('/api/radar/new-pools', async (_req, res) => {
  const poolsRes = await fetchCoinGecko('/onchain/networks/solana/new_pools?page=1', {
    ttlMs: 30_000,
  })
  if (!poolsRes.ok) {
    return res.status(502).json({ error: 'Failed to load new Solana pools', details: poolsRes.error })
  }

  const pools = (poolsRes.data?.data || []).slice(0, 12).map((p) => {
    const a = p.attributes || {}
    const baseTokenId = p.relationships?.base_token?.data?.id || ''
    const mint = baseTokenId.replace('solana_', '')
    const reserveUsd = Number(a.reserve_in_usd || 0)
    const volume24h = Number(a.volume_usd?.h24 || 0)
    const change24h = Number(a.price_change_percentage?.h24 || 0)
    const quickRisk = reserveUsd < 5_000 ? 'HIGH' : reserveUsd < 25_000 ? 'MEDIUM' : 'LOW'

    return {
      poolAddress: a.address,
      mint,
      name: a.name || 'New Pool',
      dex: p.relationships?.dex?.data?.id || 'solana',
      reserveUsd,
      volume24h,
      change24h,
      createdAt: a.pool_created_at,
      quickRisk,
    }
  })

  res.json({
    pools,
    attribution: 'Data powered by CoinGecko API',
    checkedAt: new Date().toISOString(),
  })
})

const PORT = Number(process.env.PORT || 8787)
app.listen(PORT, '0.0.0.0', () => {
  const { hasKey, plan } = getApiConfig()
  console.log(
    `[SeekerGuard Proxy] Listening on http://0.0.0.0:${PORT} (mode: ${hasKey ? `coingecko-${plan}` : 'geckoterminal-public-fallback'})`
  )
})
