import { Card } from 'heroui-native/card'
import { Text, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'

export function GuardUiTelemetry({
  sparkline,
  change24h,
  top10Pct,
  holders,
  buys,
  sells,
}: {
  sparkline?: Array<{ t: number; price: number }>
  change24h: number | null
  top10Pct: number | null
  holders: Array<{ address: string; label: string | null; percentage: number }>
  buys: number
  sells: number
}) {
  const hasSpark = Boolean(sparkline && sparkline.length >= 2)
  const hasHolders = holders.length > 0
  const hasTrades = buys + sells > 0
  if (!hasSpark && !hasHolders && !hasTrades) return null

  const W = 280
  const H = 64
  const pad = 6
  let lineD = ''
  let isDown = false
  if (hasSpark && sparkline) {
    const prices = sparkline.map((p) => p.price)
    const min = Math.min(...prices)
    const max = Math.max(...prices)
    const span = max - min || min * 0.01 || 1
    isDown = (change24h ?? prices[prices.length - 1] - prices[0]) < 0
    lineD = sparkline
      .map((p, i) => {
        const x = pad + (i / (sparkline.length - 1)) * (W - pad * 2)
        const y = H - pad - ((p.price - min) / span) * (H - pad * 2)
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
      })
      .join(' ')
  }

  const buyPct = hasTrades ? Math.round((buys / (buys + sells)) * 100) : 50

  return (
    <Card>
      <Card.Body className="gap-4">
        {hasSpark ? (
          <View className="gap-1.5">
            <View className="flex-row items-center justify-between">
              <Text className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                24h Price Curve (CoinGecko OHLCV)
              </Text>
              {change24h !== null ? (
                <Text
                  className="text-xs font-bold"
                  style={{ color: isDown ? '#EF4444' : '#10B981' }}
                >
                  {change24h >= 0 ? '+' : ''}
                  {change24h.toFixed(2)}%
                </Text>
              ) : null}
            </View>
            <Svg height={H} viewBox={`0 0 ${W} ${H}`} width="100%">
              <Path
                d={lineD}
                fill="none"
                stroke={isDown ? '#EF4444' : '#10B981'}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.4}
              />
            </Svg>
          </View>
        ) : null}

        {hasHolders ? (
          <View className="gap-2">
            <View className="flex-row items-center justify-between">
              <Text className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                Top 5 Whale Wallets (CoinGecko)
              </Text>
              {top10Pct !== null ? (
                <Text className="text-xs font-bold text-neutral-900 dark:text-white">
                  Top 10: {top10Pct}%
                </Text>
              ) : null}
            </View>
            {holders.slice(0, 5).map((h, i) => {
              const pct = Math.min(100, Math.max(2, h.percentage))
              const risky = h.percentage >= 15
              return (
                <View key={`${h.address}-${i}`} className="flex-row items-center gap-2">
                  <Text
                    className="w-20 text-[11px] text-neutral-500 dark:text-neutral-400"
                    numberOfLines={1}
                  >
                    {h.label || `${h.address.slice(0, 4)}...${h.address.slice(-3)}`}
                  </Text>
                  <View className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                    <View
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        borderRadius: 999,
                        backgroundColor: risky ? '#EF4444' : '#2563EB',
                      }}
                    />
                  </View>
                  <Text className="w-11 text-right text-[11px] font-bold text-neutral-900 dark:text-white">
                    {h.percentage.toFixed(1)}%
                  </Text>
                </View>
              )
            })}
          </View>
        ) : null}

        {hasTrades ? (
          <View className="gap-1.5">
            <View className="flex-row items-center justify-between">
              <Text className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                Recent Trade Flow
              </Text>
              <Text className="text-xs font-bold text-neutral-900 dark:text-white">
                {buys} buys / {sells} sells
              </Text>
            </View>
            <View className="h-2 w-full overflow-hidden rounded-full bg-red-500/30">
              <View
                style={{
                  width: `${buyPct}%`,
                  height: '100%',
                  backgroundColor: '#10B981',
                }}
              />
            </View>
          </View>
        ) : null}
      </Card.Body>
    </Card>
  )
}
