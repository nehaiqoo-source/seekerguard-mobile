import Ionicons from '@expo/vector-icons/Ionicons'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'

import { fetchWalletAudit } from './data-access/guard-api'
import { $pendingScanMint } from './data-access/guard-store'
import type { WalletAuditReport } from './data-access/guard-types'

export function GuardFeatureWalletAudit({ address }: { address: string }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<WalletAuditReport | null>(null)

  async function handleScanWallet() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchWalletAudit(address)
      setReport(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to scan wallet holdings.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card className="border border-emerald-500/30">
      <Card.Body className="gap-3">
        <View className="flex-row items-center gap-2">
          <Ionicons color="#10B981" name="shield-checkmark-outline" size={22} />
          <View className="flex-1">
            <Text className="text-base font-bold text-neutral-900 dark:text-white">
              Wallet Scam & Dust Scanner
            </Text>
            <Text className="text-xs text-neutral-500 dark:text-neutral-400">
              Audits your SPL holdings via CoinGecko Analyst Wallet API
            </Text>
          </View>
        </View>

        <Button isDisabled={loading} onPress={handleScanWallet} variant="primary">
          <View className="flex-row items-center gap-2">
            {loading ? <ActivityIndicator color="#FFFFFF" size="small" /> : null}
            <Button.Label>{loading ? 'Scanning Holdings...' : 'Scan Connected Wallet'}</Button.Label>
          </View>
        </Button>

        {error ? <Text className="text-xs text-amber-500">{error}</Text> : null}

        {report ? (
          <View className="gap-2 pt-1">
            <View className="flex-row justify-between rounded-xl bg-neutral-100 px-3 py-2 dark:bg-neutral-900">
              <View>
                <Text className="text-[10px] uppercase text-neutral-500">Hygiene Score</Text>
                <Text className="text-lg font-extrabold text-emerald-500">{report.hygieneScore}/100</Text>
              </View>
              <View>
                <Text className="text-[10px] uppercase text-neutral-500">Suspicious</Text>
                <Text className="text-lg font-extrabold text-red-500">{report.suspiciousCount}</Text>
              </View>
              <View>
                <Text className="text-[10px] uppercase text-neutral-500">Dust Spam</Text>
                <Text className="text-lg font-extrabold text-amber-500">{report.dustCount}</Text>
              </View>
            </View>

            {report.holdings.slice(0, 8).map((item) => {
              const color =
                item.status === 'SUSPICIOUS'
                  ? '#EF4444'
                  : item.status === 'DUST'
                    ? '#F59E0B'
                    : '#10B981'
              return (
                <Pressable
                  key={`${item.address}-${item.symbol}`}
                  className="flex-row items-center justify-between rounded-lg border border-neutral-200 px-3 py-2 dark:border-neutral-800"
                  onPress={() => {
                    $pendingScanMint.set(item.address)
                    router.push('/scan')
                  }}
                >
                  <View className="flex-1 pr-2">
                    <Text className="text-xs font-bold text-neutral-900 dark:text-white" numberOfLines={1}>
                      {item.symbol} — {item.name}
                    </Text>
                    <Text className="text-[11px] text-neutral-500" numberOfLines={1}>
                      {item.reason}
                    </Text>
                  </View>
                  <Text className="text-[11px] font-bold" style={{ color }}>
                    {item.status}
                  </Text>
                </Pressable>
              )
            })}

            <Text className="text-center text-[11px] text-neutral-500">{report.attribution}</Text>
          </View>
        ) : null}
      </Card.Body>
    </Card>
  )
}
