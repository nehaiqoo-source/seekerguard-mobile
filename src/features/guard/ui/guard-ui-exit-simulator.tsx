import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import { Card } from 'heroui-native/card'
import { useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'

function fmtUsd(v: number) {
  if (!Number.isFinite(v)) return '—'
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`
  if (Math.abs(v) >= 1_000) return `$${(v / 1_000).toFixed(1)}K`
  return `$${v.toFixed(0)}`
}

export function GuardUiExitSimulator({
  symbol,
  liquidityUsd,
  fdvUsd,
  topWhalePct,
}: {
  symbol: string
  liquidityUsd: number | null
  fdvUsd: number | null
  topWhalePct: number | null
}) {
  const [tradeUsd, setTradeUsd] = useState(1000)
  const [whaleDumpPct, setWhaleDumpPct] = useState(25)

  const effectiveLiq = Math.max(50, liquidityUsd ?? 10_000)
  const halfReserve = effectiveLiq / 2
  const whaleShare = topWhalePct ?? 12
  const effectiveFdv = fdvUsd && fdvUsd > 0 ? fdvUsd : effectiveLiq * 4

  const sim = useMemo(() => {
    const dexFee = 0.003
    const entryAfterFee = tradeUsd * (1 - dexFee)
    const entryImpact = entryAfterFee / (halfReserve + entryAfterFee)
    const tokensAtSpot = entryAfterFee * (1 - entryImpact)

    const whaleBagUsd = effectiveFdv * (whaleShare / 100)
    const whaleSellUsd = whaleBagUsd * (whaleDumpPct / 100)
    const postPriceRatio = Math.pow(halfReserve / (halfReserve + whaleSellUsd), 2)

    const posBeforeExit = tokensAtSpot * postPriceRatio
    const remReserve = halfReserve * Math.sqrt(postPriceRatio)
    const exitImpact = posBeforeExit / (Math.max(1, remReserve) + posBeforeExit)
    const exitUsd = Math.max(0, posBeforeExit * (1 - exitImpact) * (1 - dexFee))

    const lossPct = Math.min(99.9, (Math.max(0, tradeUsd - exitUsd) / tradeUsd) * 100)
    const severity: 'SAFE' | 'CAUTION' | 'DANGER' =
      lossPct >= 35 ? 'DANGER' : lossPct >= 12 ? 'CAUTION' : 'SAFE'

    const curve = Array.from({ length: 11 }, (_, idx) => {
      const dp = idx * 10
      const wSell = whaleBagUsd * (dp / 100)
      const pr = Math.pow(halfReserve / (halfReserve + wSell), 2)
      const pv = tokensAtSpot * pr
      const rr = halfReserve * Math.sqrt(pr)
      const ei = pv / (Math.max(1, rr) + pv)
      return Math.max(0, pv * (1 - ei) * (1 - dexFee))
    })

    return { entryImpactPct: entryImpact * 100, exitUsd, lossPct, severity, curve }
  }, [tradeUsd, whaleDumpPct, halfReserve, effectiveFdv, whaleShare])

  const accent =
    sim.severity === 'DANGER' ? '#EF4444' : sim.severity === 'CAUTION' ? '#F59E0B' : '#10B981'

  const W = 280
  const H = 68
  const pad = 8
  const lineD = sim.curve
    .map((val, i) => {
      const x = pad + (i / 10) * (W - pad * 2)
      const y = H - pad - (val / Math.max(1, tradeUsd)) * (H - pad * 2)
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')
  const markerX = pad + (whaleDumpPct / 100) * (W - pad * 2)
  const markerY = H - pad - (sim.exitUsd / Math.max(1, tradeUsd)) * (H - pad * 2)

  async function selectDump(pct: number) {
    setWhaleDumpPct(pct)
    if (pct >= 50) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    } else {
      await Haptics.selectionAsync()
    }
  }

  return (
    <Card className="border border-neutral-200 dark:border-neutral-800">
      <Card.Body className="gap-3">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <Ionicons color={accent} name="flame" size={18} />
            <Text className="text-sm font-bold text-neutral-900 dark:text-white">
              “If I Ape” Exit-Trap Simulator
            </Text>
          </View>
          <Text className="text-xs font-extrabold" style={{ color: accent }}>
            {sim.severity === 'DANGER'
              ? 'EXIT TRAP'
              : sim.severity === 'CAUTION'
                ? 'HIGH SLIPPAGE'
                : 'LIQUID EXIT'}
          </Text>
        </View>

        <Text className="text-[11px] text-neutral-500 dark:text-neutral-400">
          Live AMM test using {symbol} CoinGecko liquidity ({fmtUsd(effectiveLiq)}) & #1 whale ({whaleShare.toFixed(1)}%)
        </Text>

        {/* Trade Size Chips */}
        <View className="gap-1.5">
          <Text className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
            Trade Size: {fmtUsd(tradeUsd)}
          </Text>
          <View className="flex-row gap-2">
            {[250, 1000, 5000, 10000].map((amt) => {
              const active = tradeUsd === amt
              return (
                <Pressable
                  key={amt}
                  onPress={() => {
                    setTradeUsd(amt)
                    void Haptics.selectionAsync()
                  }}
                  className={`flex-1 items-center rounded-lg py-1.5 ${
                    active
                      ? 'bg-neutral-900 dark:bg-white'
                      : 'bg-neutral-100 dark:bg-neutral-800'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      active
                        ? 'text-white dark:text-neutral-900'
                        : 'text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    {fmtUsd(amt)}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        {/* Whale Dump Chips */}
        <View className="gap-1.5">
          <Text className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
            If #1 Whale Dumps: {whaleDumpPct}% of bag
          </Text>
          <View className="flex-row gap-2">
            {[0, 25, 50, 100].map((pct) => {
              const active = whaleDumpPct === pct
              return (
                <Pressable
                  key={pct}
                  onPress={() => void selectDump(pct)}
                  className={`flex-1 items-center rounded-lg py-1.5 ${
                    active ? 'bg-red-600' : 'bg-neutral-100 dark:bg-neutral-800'
                  }`}
                >
                  <Text
                    className={`text-xs font-bold ${
                      active ? 'text-white' : 'text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    {pct}%
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        {/* Outcome Metrics */}
        <View className="flex-row justify-between rounded-xl bg-neutral-100 px-3 py-2.5 dark:bg-neutral-900">
          <View>
            <Text className="text-[10px] text-neutral-500">Entry Impact</Text>
            <Text className="text-xs font-bold text-neutral-900 dark:text-white">
              -{sim.entryImpactPct.toFixed(2)}%
            </Text>
          </View>
          <View>
            <Text className="text-[10px] text-neutral-500">You Get Back</Text>
            <Text className="text-xs font-extrabold" style={{ color: accent }}>
              {fmtUsd(sim.exitUsd)}
            </Text>
          </View>
          <View className="items-end">
            <Text className="text-[10px] text-neutral-500">Est. Loss</Text>
            <Text className="text-xs font-extrabold" style={{ color: accent }}>
              -{sim.lossPct.toFixed(1)}%
            </Text>
          </View>
        </View>

        {/* Live Exit Curve */}
        <Svg height={H} viewBox={`0 0 ${W} ${H}`} width="100%">
          <Path d={lineD} fill="none" stroke={accent} strokeLinecap="round" strokeWidth={2.5} />
          <Circle cx={markerX} cy={markerY} fill="#FFFFFF" r={5} stroke={accent} strokeWidth={2.5} />
        </Svg>
      </Card.Body>
    </Card>
  )
}
