import Ionicons from '@expo/vector-icons/Ionicons'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { View, Text, ActivityIndicator } from 'react-native'
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated'
import type { TokenAuditReport } from '../data-access/guard-types'
import { GuardUiRiskGauge } from './guard-ui-animations'
import { GuardUiExitSimulator } from './guard-ui-exit-simulator'
import { GuardUiTelemetry } from './guard-ui-telemetry'

function fmtUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`
  if (value < 0.01 && value > 0) return `$${value.toPrecision(4)}`
  return `$${value.toFixed(2)}`
}

export function GuardUiAuditReport({
  report,
  isWatched,
  onToggleWatchlist,
  onRecordOnChain,
  isRecordingOnChain,
  onChainSignature,
  walletConnected,
}: {
  report: TokenAuditReport
  isWatched: boolean
  onToggleWatchlist: () => void
  onRecordOnChain: () => void
  isRecordingOnChain: boolean
  onChainSignature: string | null
  walletConnected: boolean
}) {
  const isDanger = report.verdict === 'DANGER'
  const isCaution = report.verdict === 'CAUTION'

  const badgeBg = isDanger
    ? 'bg-red-500/15 border-red-500/40'
    : isCaution
      ? 'bg-amber-500/15 border-amber-500/40'
      : 'bg-emerald-500/15 border-emerald-500/40'

  const verdictColor = isDanger ? '#EF4444' : isCaution ? '#F59E0B' : '#10B981'
  const verdictIcon = isDanger ? 'skull' : isCaution ? 'warning' : 'shield-checkmark'

  return (
    <Animated.View entering={FadeInDown.duration(400)} className="gap-4">
      {/* Verdict Header Card */}
      <Animated.View entering={ZoomIn.duration(350)}>
        <Card className={`border ${badgeBg}`}>
          <Card.Body className="gap-3">
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1 gap-1">
                <View className="flex-row items-center gap-2">
                  <Ionicons color={verdictColor} name={verdictIcon} size={22} />
                  <Text className="flex-1 text-lg font-bold text-neutral-900 dark:text-white" numberOfLines={1}>
                    {report.token.name} ({report.token.symbol})
                  </Text>
                </View>
                <Text className="text-xs text-neutral-500 dark:text-neutral-400" numberOfLines={1}>
                  {report.address}
                </Text>
              </View>
              <GuardUiRiskGauge score={report.riskScore} verdict={report.verdict} />
            </View>

          <Text className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
            {report.recommendation}
          </Text>

          {/* Metrics Grid */}
          <View className="flex-row flex-wrap gap-2 pt-1">
            <MetricPill label="Price" value={fmtUsd(report.token.priceUsd)} />
            <MetricPill label="Liquidity" value={fmtUsd(report.token.totalReserveUsd)} />
            <MetricPill label="24h Vol" value={fmtUsd(report.token.volume24hUsd)} />
            <MetricPill
              label="GT Score"
              value={report.token.gtScore !== null ? `${Math.round(report.token.gtScore)}/100` : '—'}
            />
            <MetricPill
              label="Top 10 Hold"
              value={report.holders.top10Pct !== null ? `${report.holders.top10Pct}%` : '—'}
            />
            <MetricPill
              label="LP Pulls"
              value={
                report.activity.liquidityRemovalsCount > 0
                  ? `${report.activity.liquidityRemovalsCount} (${fmtUsd(report.activity.removedLiquidityUsd)})`
                  : 'None'
              }
            />
          </View>
        </Card.Body>
      </Card>
      </Animated.View>

      {/* Interactive "If I Ape" Exit-Trap & Whale-Dump Simulator */}
      <GuardUiExitSimulator
        fdvUsd={report.token.fdvUsd}
        liquidityUsd={report.token.totalReserveUsd}
        symbol={report.token.symbol}
        topWhalePct={report.holders.topHoldersPreview?.[0]?.percentage ?? null}
      />

      {/* CoinGecko OHLCV Sparkline, Top 5 Whales & Trade Flow */}
      <GuardUiTelemetry
        buys={report.activity.recentBuys}
        change24h={report.token.priceChange24h}
        holders={report.holders.topHoldersPreview || []}
        sells={report.activity.recentSells}
        sparkline={report.sparkline}
        top10Pct={report.holders.top10Pct}
      />

      {/* Action Buttons */}
      <View className="gap-2">
        <Button onPress={onToggleWatchlist} variant={isWatched ? 'secondary' : 'primary'}>
          <View className="flex-row items-center gap-2">
            <Ionicons
              color={isWatched ? '#10B981' : '#FFFFFF'}
              name={isWatched ? 'notifications' : 'notifications-outline'}
              size={18}
            />
            <Button.Label>
              {isWatched ? 'Watching for Rug Alerts (Tap to Remove)' : 'Watch for Rug-Pull Push Alerts'}
            </Button.Label>
          </View>
        </Button>

        <Button
          isDisabled={!walletConnected || isDanger || isRecordingOnChain}
          onPress={onRecordOnChain}
          variant="outline"
        >
          <View className="flex-row items-center gap-2">
            {isRecordingOnChain ? (
              <ActivityIndicator size="small" />
            ) : (
              <Ionicons color={isDanger ? '#EF4444' : '#10B981'} name="checkmark-done-circle-outline" size={18} />
            )}
            <Button.Label>
              {isDanger
                ? 'Blocked: High Scam Risk (Cannot Attest Safe)'
                : !walletConnected
                  ? 'Connect Seeker Wallet to Attest On-Chain'
                  : 'Sign & Attest Safe Audit On-Chain (MWA)'}
            </Button.Label>
          </View>
        </Button>

        {onChainSignature ? (
          <Text className="text-xs text-emerald-600 dark:text-emerald-400">
            On-chain audit memo sent! Sig: {onChainSignature.slice(0, 16)}...
          </Text>
        ) : null}
      </View>

      {/* Red Flags */}
      {report.redFlags.length > 0 ? (
        <Card className="border border-red-500/30">
          <Card.Body className="gap-2">
            <Text className="text-sm font-bold text-red-500">Critical Red Flags ({report.redFlags.length})</Text>
            {report.redFlags.map((flag) => (
              <View key={flag.code} className="gap-0.5">
                <Text className="text-sm font-semibold text-neutral-900 dark:text-white">• {flag.title}</Text>
                <Text className="text-xs text-neutral-600 dark:text-neutral-300">{flag.detail}</Text>
              </View>
            ))}
          </Card.Body>
        </Card>
      ) : null}

      {/* Warnings */}
      {report.warnings.length > 0 ? (
        <Card className="border border-amber-500/30">
          <Card.Body className="gap-2">
            <Text className="text-sm font-bold text-amber-500">Warnings ({report.warnings.length})</Text>
            {report.warnings.map((flag) => (
              <View key={flag.code} className="gap-0.5">
                <Text className="text-sm font-semibold text-neutral-900 dark:text-white">• {flag.title}</Text>
                <Text className="text-xs text-neutral-600 dark:text-neutral-300">{flag.detail}</Text>
              </View>
            ))}
          </Card.Body>
        </Card>
      ) : null}

      {/* Green Flags */}
      {report.greenFlags.length > 0 ? (
        <Card className="border border-emerald-500/30">
          <Card.Body className="gap-2">
            <Text className="text-sm font-bold text-emerald-500">Safety Signals ({report.greenFlags.length})</Text>
            {report.greenFlags.map((flag) => (
              <View key={flag.code} className="gap-0.5">
                <Text className="text-sm font-semibold text-neutral-900 dark:text-white">• {flag.title}</Text>
                <Text className="text-xs text-neutral-600 dark:text-neutral-300">{flag.detail}</Text>
              </View>
            ))}
          </Card.Body>
        </Card>
      ) : null}

      <Text className="text-center text-xs text-neutral-500 dark:text-neutral-400">
        {report.attribution} • Checked {new Date(report.checkedAt).toLocaleTimeString()}
      </Text>
    </Animated.View>
  )
}

function MetricPill({ label, value }: { label: string; value: string }) {
  return (
    <View className="rounded-lg bg-neutral-100 px-3 py-1.5 dark:bg-neutral-900">
      <Text className="text-[10px] uppercase text-neutral-500 dark:text-neutral-400">{label}</Text>
      <Text className="text-xs font-bold text-neutral-900 dark:text-white">{value}</Text>
    </View>
  )
}
