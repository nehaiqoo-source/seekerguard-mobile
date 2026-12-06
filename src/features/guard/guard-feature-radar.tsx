import Ionicons from '@expo/vector-icons/Ionicons'
import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'

import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { fetchNewPoolsRadar, fetchWatchlistCheck } from './data-access/guard-api'
import { triggerRugAlertNotification } from './data-access/guard-notifications'
import { $pendingScanMint, $watchlist, removeFromWatchlist } from './data-access/guard-store'

export function GuardFeatureRadar() {
  const router = useRouter()
  const watchlist = useStore($watchlist)
  const [alertStatus, setAlertStatus] = useState<string | null>(null)

  const addresses = watchlist.map((t) => t.address)

  const watchlistQuery = useQuery({
    queryKey: ['guard-watchlist-check', addresses.join(',')],
    queryFn: () => fetchWatchlistCheck(addresses),
    enabled: addresses.length > 0,
    refetchInterval: 45_000,
  })

  const radarQuery = useQuery({
    queryKey: ['guard-new-pools-radar'],
    queryFn: () => fetchNewPoolsRadar(),
    refetchInterval: 60_000,
  })

  async function handleCheckAlertsNow() {
    const res = await watchlistQuery.refetch()
    const alerts = res.data?.alerts || []
    if (alerts.length > 0) {
      const first = alerts[0]
      const meta = watchlist.find((t) => t.address === first.address)
      await triggerRugAlertNotification(
        `SeekerGuard Alert: ${meta?.symbol || 'Token'}`,
        first.alertReasons.join(' • ')
      )
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      setAlertStatus(`Triggered push alert for ${alerts.length} risky watched token(s)!`)
    } else {
      setAlertStatus('All watched tokens look stable right now.')
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    }
  }

  async function handleTestPushAlert() {
    const sent = await triggerRugAlertNotification(
      'SeekerGuard Rug-Pull Alert (Demo)',
      'Liquidity dropped below $5,000 (-42% in 10m). Tap to audit before swapping.'
    )
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
    setAlertStatus(
      sent
        ? 'Native Android push notification sent!'
        : 'Enable notification permissions in Android settings to receive alerts.'
    )
  }

  return (
    <ShellUiPage>
      <View className="gap-1 pt-2">
        <Text className="text-2xl font-extrabold text-neutral-900 dark:text-white">
          Rug Radar & Alerts
        </Text>
        <Text className="text-sm text-neutral-500 dark:text-neutral-400">
          Live watchlist crash/liquidity push alerts + newly launched Solana pools powered by CoinGecko.
        </Text>
      </View>

      {/* Watchlist Push Alerts */}
      <Card>
        <Card.Body className="gap-3">
          <View className="flex-row items-center justify-between">
            <Text className="text-base font-bold text-neutral-900 dark:text-white">
              Watched Tokens ({watchlist.length})
            </Text>
            <Button onPress={handleCheckAlertsNow} size="sm" variant="primary">
              <Button.Label>Check Alerts</Button.Label>
            </Button>
          </View>

          {alertStatus ? (
            <Text className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{alertStatus}</Text>
          ) : null}

          {watchlist.length === 0 ? (
            <Text className="text-sm text-neutral-500">
              No tokens watched yet. Audit a token in Scan and tap Watch for Rug-Pull Push Alerts.
            </Text>
          ) : (
            <View className="gap-2">
              {watchlist.map((token) => {
                const live = watchlistQuery.data?.tokens.find((t) => t.address === token.address)
                const change = live?.change24h
                const isAlert = Boolean(live?.alertTriggered)
                return (
                  <View
                    key={token.address}
                    className={`flex-row items-center justify-between rounded-xl border px-3 py-2.5 ${
                      isAlert
                        ? 'border-red-500/40 bg-red-500/10'
                        : 'border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900'
                    }`}
                  >
                    <Pressable
                      className="flex-1"
                      onPress={() => {
                        $pendingScanMint.set(token.address)
                        router.push('/scan')
                      }}
                    >
                      <Text className="text-sm font-bold text-neutral-900 dark:text-white">
                        {token.symbol} • {token.name}
                      </Text>
                      <Text className="text-xs text-neutral-500 dark:text-neutral-400">
                        {live?.priceUsd ? `$${live.priceUsd < 0.01 ? live.priceUsd.toPrecision(4) : live.priceUsd.toFixed(4)}` : 'Fetching...'}
                        {change !== null && change !== undefined
                          ? ` (${change >= 0 ? '+' : ''}${change.toFixed(1)}% 24h)`
                          : ''}
                      </Text>
                    </Pressable>
                    <Pressable onPress={() => removeFromWatchlist(token.address)} className="p-2">
                      <Ionicons color="#9CA3AF" name="trash-outline" size={18} />
                    </Pressable>
                  </View>
                )
              })}
            </View>
          )}

          <Button onPress={handleTestPushAlert} size="sm" variant="outline">
            <View className="flex-row items-center gap-2">
              <Ionicons color="#F59E0B" name="notifications-outline" size={16} />
              <Button.Label>Test Native Push Alert Notification</Button.Label>
            </View>
          </Button>
        </Card.Body>
      </Card>

      {/* Live New Solana Pools Radar */}
      <Card>
        <Card.Body className="gap-3">
          <View className="flex-row items-center justify-between">
            <Text className="text-base font-bold text-neutral-900 dark:text-white">
              Live New Solana Pools
            </Text>
            <Button onPress={() => radarQuery.refetch()} size="sm" variant="outline">
              <Button.Label>Refresh</Button.Label>
            </Button>
          </View>

          {radarQuery.isLoading ? (
            <ActivityIndicator />
          ) : radarQuery.isError ? (
            <Text className="text-xs text-red-500">
              Could not reach proxy. Check Settings → Proxy URL.
            </Text>
          ) : (
            <View className="gap-2">
              {(radarQuery.data?.pools || []).map((pool) => {
                const riskColor =
                  pool.quickRisk === 'HIGH'
                    ? '#EF4444'
                    : pool.quickRisk === 'MEDIUM'
                      ? '#F59E0B'
                      : '#10B981'
                return (
                  <Pressable
                    key={pool.poolAddress}
                    className="flex-row items-center justify-between rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2.5 dark:border-neutral-800 dark:bg-neutral-900"
                    onPress={() => {
                      if (pool.mint) {
                        $pendingScanMint.set(pool.mint)
                        router.push('/scan')
                      }
                    }}
                  >
                    <View className="flex-1 pr-2">
                      <Text className="text-sm font-bold text-neutral-900 dark:text-white" numberOfLines={1}>
                        {pool.name}
                      </Text>
                      <Text className="text-xs text-neutral-500 dark:text-neutral-400">
                        DEX: {pool.dex} • Liq: ${Math.round(pool.reserveUsd).toLocaleString()}
                      </Text>
                    </View>
                    <View className="items-end">
                      <Text className="text-xs font-extrabold" style={{ color: riskColor }}>
                        {pool.quickRisk} RISK
                      </Text>
                      <Text className="text-[10px] text-neutral-400">Tap to Audit →</Text>
                    </View>
                  </Pressable>
                )
              })}
            </View>
          )}
        </Card.Body>
      </Card>

      <Text className="text-center text-xs text-neutral-500 dark:text-neutral-400">
        Data powered by CoinGecko API
      </Text>
    </ShellUiPage>
  )
}
