const PRO_BASE = 'https://pro-api.coingecko.com/api/v3'
const DEMO_BASE = 'https://api.coingecko.com/api/v3'
const PUBLIC_GT_BASE = 'https://api.geckoterminal.com/api/v2'

// Simple in-memory TTL cache to protect CoinGecko rate limits
const cache = new Map()

function getCached(key) {
  const entry = cache.get(key)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    cache.delete(key)
    return null
  }
  return entry.value
}

function setCached(key, value, ttlMs) {
  cache.set(key, { value, expiresAt: Date.now() + ttlMs })
}

export function getApiConfig() {
  const apiKey = (process.env.COINGECKO_API_KEY || '').trim()
  const plan = (process.env.COINGECKO_PLAN || 'pro').trim().toLowerCase()
  const hasKey = Boolean(apiKey && !apiKey.startsWith('your_'))
  return { apiKey, plan, hasKey }
}

export async function fetchCoinGecko(path, { ttlMs = 30_000, onchain = true } = {}) {
  const { apiKey, plan, hasKey } = getApiConfig()
  const cacheKey = `${plan}:${hasKey}:${path}`
  const cached = getCached(cacheKey)
  if (cached) return { ok: true, status: 200, data: cached, source: 'cache' }

  let url
  const headers = { Accept: 'application/json' }

  if (hasKey && plan === 'pro') {
    url = `${PRO_BASE}${path}`
    headers['x-cg-pro-api-key'] = apiKey
  } else if (hasKey && plan === 'demo') {
    url = `${DEMO_BASE}${path}`
    headers['x-cg-demo-api-key'] = apiKey
  } else if (onchain && path.startsWith('/onchain/')) {
    // Keyless fallback to public GeckoTerminal v2 API for basic onchain endpoints
    url = `${PUBLIC_GT_BASE}${path.replace('/onchain', '')}`
  } else {
    url = `${DEMO_BASE}${path}`
  }

  try {
    const res = await fetch(url, { headers })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      return { ok: false, status: res.status, error: text.slice(0, 300), url }
    }
    const data = await res.json()
    setCached(cacheKey, data, ttlMs)
    return {
      ok: true,
      status: 200,
      data,
      source: hasKey ? `coingecko-${plan}` : 'geckoterminal-public',
    }
  } catch (err) {
    return { ok: false, status: 502, error: err?.message || 'Network error', url }
  }
}
