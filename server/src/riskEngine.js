// Well-known official Solana mints to catch fake impersonator tokens
const OFFICIAL_SOLANA_MINTS = {
  SOL: 'So11111111111111111111111111111111111111112',
  WSOL: 'So11111111111111111111111111111111111111112',
  USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  USDT: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  JUP: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  BONK: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  WIF: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
  PYTH: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3',
  JTO: 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL',
  RAY: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
  ORCA: 'orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE',
  SKR: 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3',
}

function num(v, fallback = null) {
  if (v === null || v === undefined || v === '') return fallback
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

export function analyzeTokenRisk({
  address,
  tokenData,
  tokenInfo,
  topHolders,
  liquidityEvents,
  trades,
  ohlcv,
}) {
  const dataAttr = tokenData?.data?.attributes || {}
  const infoAttr = tokenInfo?.data?.attributes || {}

  const name = infoAttr.name || dataAttr.name || 'Unknown Token'
  const symbol = (infoAttr.symbol || dataAttr.symbol || '???').toUpperCase()
  const imageUrl = infoAttr.image_url || dataAttr.image_url || null
  const coingeckoId = infoAttr.coingecko_coin_id || dataAttr.coingecko_coin_id || null

  const priceUsd = num(dataAttr.price_usd)
  const fdvUsd = num(dataAttr.fdv_usd)
  const marketCapUsd = num(dataAttr.market_cap_usd)
  const totalReserveUsd = num(dataAttr.total_reserve_in_usd)
  const volume24hUsd = num(dataAttr.volume_usd?.h24)
  const gtScore = num(infoAttr.gt_score)
  const gtDetails = infoAttr.gt_score_details || {}
  const isNsfw = Boolean(infoAttr.is_nsfw)
  const launchpad = infoAttr.launchpad_details || dataAttr.launchpad_details || null

  // Top pools from included array
  const includedPools = Array.isArray(tokenData?.included)
    ? tokenData.included
        .filter((i) => i.type === 'pool')
        .map((p) => ({
          address: p.attributes?.address || p.id?.replace('solana_', ''),
          name: p.attributes?.name || 'Pool',
          dex: p.relationships?.dex?.data?.id || 'unknown',
          reserveUsd: num(p.attributes?.reserve_in_usd, 0),
          volume24hUsd: num(p.attributes?.volume_usd?.h24, 0),
          priceChange24h: num(p.attributes?.price_change_percentage?.h24, 0),
        }))
    : []

  const topPool = includedPools[0] || null

  // Holder distribution
  const distTop10 = num(infoAttr.holders?.distribution_percentage?.top_10)
  const holdersList = Array.isArray(topHolders?.data?.attributes?.holders)
    ? topHolders.data.attributes.holders
    : []
  const top5Pct =
    holdersList.length > 0
      ? holdersList.slice(0, 5).reduce((sum, h) => sum + (num(h.percentage, 0) || 0), 0)
      : null
  const top10Pct =
    distTop10 ??
    (holdersList.length > 0
      ? holdersList.slice(0, 10).reduce((sum, h) => sum + (num(h.percentage, 0) || 0), 0)
      : null)

  // Liquidity events analysis (PumpSwap / Meteora DAMM v2 on Analyst+)
  const liqEvents = Array.isArray(liquidityEvents?.data) ? liquidityEvents.data : []
  const removeEvents = liqEvents.filter(
    (e) => (e.attributes?.kind || '').toLowerCase() === 'remove'
  )
  const removedLiquidityUsd = removeEvents.reduce(
    (sum, e) => sum + (num(e.attributes?.volume_in_usd, 0) || 0),
    0
  )

  // Recent trades buy/sell pressure
  const tradeList = Array.isArray(trades?.data) ? trades.data : []
  const buys = tradeList.filter((t) => (t.attributes?.kind || '').toLowerCase() === 'buy').length
  const sells = tradeList.filter((t) => (t.attributes?.kind || '').toLowerCase() === 'sell').length

  // Risk scoring: start at 15 (neutral baseline) and add/subtract based on live onchain evidence
  let riskScore = 15
  const redFlags = []
  const warnings = []
  const greenFlags = []

  // 1. Impersonator / Fake Token Phishing Check
  const officialMint = OFFICIAL_SOLANA_MINTS[symbol]
  if (officialMint && officialMint !== address) {
    riskScore += 55
    redFlags.push({
      code: 'IMPERSONATOR_TOKEN',
      title: `Fake ${symbol} Impersonator`,
      detail: `Uses symbol "${symbol}" but mint address does NOT match official Solana ${symbol} (${officialMint.slice(0, 6)}...${officialMint.slice(-4)}). High phishing/scam risk.`,
      severity: 'critical',
    })
  }

  // 2. CoinGecko Verification
  if (coingeckoId) {
    riskScore -= 12
    greenFlags.push({
      code: 'COINGECKO_VERIFIED',
      title: 'Listed on CoinGecko',
      detail: `Verified CoinGecko coin ID: ${coingeckoId}.`,
    })
  } else {
    riskScore += 15
    warnings.push({
      code: 'UNLISTED_TOKEN',
      title: 'Not Listed on CoinGecko Main Directory',
      detail: 'Unverified long-tail onchain token — verify contract before signing.',
    })
  }

  // 3. Liquidity Depth & Rug-Pull Risk
  const effectiveLiquidity = totalReserveUsd ?? topPool?.reserveUsd ?? null
  if (effectiveLiquidity !== null) {
    if (effectiveLiquidity < 2_500) {
      riskScore += 32
      redFlags.push({
        code: 'CRITICAL_LOW_LIQUIDITY',
        title: 'Critically Low Liquidity',
        detail: `Only $${Math.round(effectiveLiquidity).toLocaleString()} in pool reserves. Easy to rug or trap buyers with extreme slippage.`,
        severity: 'high',
      })
    } else if (effectiveLiquidity < 25_000) {
      riskScore += 14
      warnings.push({
        code: 'THIN_LIQUIDITY',
        title: 'Thin Pool Liquidity',
        detail: `$${Math.round(effectiveLiquidity).toLocaleString()} liquidity — medium slippage and rug exposure.`,
      })
    } else if (effectiveLiquidity >= 250_000) {
      riskScore -= 8
      greenFlags.push({
        code: 'DEEP_LIQUIDITY',
        title: 'Strong Pool Liquidity',
        detail: `$${Math.round(effectiveLiquidity).toLocaleString()} total onchain reserves.`,
      })
    }
  } else {
    riskScore += 20
    warnings.push({
      code: 'NO_LIQUIDITY_DATA',
      title: 'No Active DEX Liquidity Found',
      detail: 'Could not verify active Solana DEX pool reserves.',
    })
  }

  // 4. Recent Liquidity Removal (Active Rug-Pull Signal)
  if (removeEvents.length >= 2 && removedLiquidityUsd > 5_000) {
    riskScore += 28
    redFlags.push({
      code: 'LIQUIDITY_DRAIN',
      title: 'Active Liquidity Removal Detected',
      detail: `${removeEvents.length} recent remove-liquidity events totaling $${Math.round(removedLiquidityUsd).toLocaleString()} on ${topPool?.dex || 'DEX'}.`,
      severity: 'critical',
    })
  } else if (removeEvents.length >= 1 && removedLiquidityUsd > 1_000) {
    riskScore += 12
    warnings.push({
      code: 'RECENT_LP_WITHDRAWAL',
      title: 'Recent LP Withdrawal',
      detail: `$${Math.round(removedLiquidityUsd).toLocaleString()} removed across ${removeEvents.length} event(s).`,
    })
  }

  // 5. Whale / Top Holder Concentration
  if (top10Pct !== null) {
    if (top10Pct >= 70) {
      riskScore += 26
      redFlags.push({
        code: 'EXTREME_CONCENTRATION',
        title: 'Extreme Whale Concentration',
        detail: `Top 10 wallets control ${top10Pct.toFixed(1)}% of total supply — high coordinated dump risk.`,
        severity: 'high',
      })
    } else if (top10Pct >= 45) {
      riskScore += 12
      warnings.push({
        code: 'HIGH_CONCENTRATION',
        title: 'Elevated Top-10 Concentration',
        detail: `Top 10 wallets hold ${top10Pct.toFixed(1)}% of supply.`,
      })
    } else if (top10Pct < 25) {
      riskScore -= 5
      greenFlags.push({
        code: 'HEALTHY_DISTRIBUTION',
        title: 'Healthy Holder Distribution',
        detail: `Top 10 holders own ${top10Pct.toFixed(1)}% of supply.`,
      })
    }
  }

  // 6. GT Score (CoinGecko / GeckoTerminal composite trust score)
  if (gtScore !== null) {
    if (gtScore < 35) {
      riskScore += 20
      redFlags.push({
        code: 'LOW_GT_SCORE',
        title: `Low CoinGecko GT Score (${gtScore.toFixed(0)}/100)`,
        detail: 'Low pool, transaction, or metadata trust score on GeckoTerminal.',
        severity: 'high',
      })
    } else if (gtScore >= 75) {
      riskScore -= 8
      greenFlags.push({
        code: 'HIGH_GT_SCORE',
        title: `Strong GT Trust Score (${gtScore.toFixed(0)}/100)`,
        detail: 'Passes pool, transaction, creation, and info quality checks.',
      })
    }
  }

  // 7. Bonding Curve / Non-Graduated Launchpad Warning
  if (launchpad && launchpad.completed === false) {
    riskScore += 12
    warnings.push({
      code: 'UNGRADUATED_LAUNCHPAD',
      title: 'Pre-Graduation Launchpad Token',
      detail: `Still on bonding curve (${launchpad.graduation_percentage ?? '?'}% graduated) — high volatility and sniper risk.`,
    })
  }

  // 8. Heavy Sell Pressure in Recent Trades
  if (tradeList.length >= 10 && sells / tradeList.length >= 0.78) {
    riskScore += 14
    warnings.push({
      code: 'HEAVY_SELL_PRESSURE',
      title: 'Heavy Dump Pressure',
      detail: `${sells} of last ${tradeList.length} trades are sells (${Math.round((sells / tradeList.length) * 100)}%).`,
    })
  }

  // 9. NSFW Flag
  if (isNsfw) {
    riskScore += 10
    warnings.push({
      code: 'NSFW_FLAGGED',
      title: 'NSFW / Spam Token Flagged',
      detail: 'Flagged as NSFW or spam metadata by CoinGecko.',
    })
  }

  // 10. Socials presence
  const hasSocials =
    (Array.isArray(infoAttr.websites) && infoAttr.websites.length > 0) ||
    Boolean(infoAttr.twitter_handle || infoAttr.telegram_handle)
  if (hasSocials) {
    greenFlags.push({
      code: 'SOCIALS_LINKED',
      title: 'Verified Metadata Links',
      detail: 'Token has published website or social channels.',
    })
  }

  // Clamp 0..100
  riskScore = Math.max(0, Math.min(100, Math.round(riskScore)))

  let verdict = 'SAFE'
  let recommendation = 'No critical scam or rug-pull signals detected. Still verify amounts before signing.'
  if (riskScore >= 60 || redFlags.some((f) => f.severity === 'critical')) {
    verdict = 'DANGER'
    recommendation = 'DO NOT SIGN OR BUY. Critical scam, impersonator, or rug-pull indicators detected.'
  } else if (riskScore >= 30) {
    verdict = 'CAUTION'
    recommendation = 'Proceed with caution. Unverified or risky onchain metrics found.'
  }

  const rawOhlcv = Array.isArray(ohlcv?.data?.attributes?.ohlcv_list)
    ? ohlcv.data.attributes.ohlcv_list
    : []
  const sparkline = rawOhlcv
    .slice()
    .reverse()
    .map((row) => ({ t: Number(row[0]), price: Number(row[4]) }))
    .filter((p) => Number.isFinite(p.price) && p.price > 0)

  return {
    address,
    verdict,
    riskScore,
    recommendation,
    token: {
      name,
      symbol,
      imageUrl,
      coingeckoId,
      priceUsd,
      fdvUsd,
      marketCapUsd,
      totalReserveUsd: effectiveLiquidity,
      volume24hUsd,
      priceChange24h: topPool?.priceChange24h ?? null,
      gtScore,
      gtDetails,
      topPool,
    },
    holders: {
      top5Pct: top5Pct !== null ? Number(top5Pct.toFixed(2)) : null,
      top10Pct: top10Pct !== null ? Number(top10Pct.toFixed(2)) : null,
      topHoldersPreview: holdersList.slice(0, 5).map((h) => ({
        address: h.address,
        label: h.label || null,
        percentage: num(h.percentage, 0),
      })),
    },
    sparkline,
    activity: {
      recentBuys: buys,
      recentSells: sells,
      liquidityRemovalsCount: removeEvents.length,
      removedLiquidityUsd: Math.round(removedLiquidityUsd),
    },
    redFlags,
    warnings,
    greenFlags,
    attribution: 'Data powered by CoinGecko API',
    checkedAt: new Date().toISOString(),
  }
}
