import { useStore } from '@nanostores/react'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { useState } from 'react'
import { Text, TextInput, View } from 'react-native'

import { fetchProxyHealth } from '../data-access/guard-api'
import { $proxyUrl, DEFAULT_PROXY_URL, setProxyUrl } from '../data-access/guard-store'

export function GuardUiProxySettings() {
  const currentUrl = useStore($proxyUrl)
  const [draft, setDraft] = useState(currentUrl)
  const [status, setStatus] = useState<string | null>(null)

  async function handleSaveAndTest() {
    setProxyUrl(draft)
    setStatus('Testing proxy connection...')
    try {
      const health = await fetchProxyHealth()
      setStatus(
        health.coingeckoConfigured
          ? `Connected (${health.mode}) — CoinGecko API Key active on server`
          : `Connected (${health.mode}) — Add COINGECKO_API_KEY to server/.env for Analyst+ signals`
      )
    } catch (err) {
      setStatus(`Failed: ${err instanceof Error ? err.message : 'Unreachable'}`)
    }
  }

  return (
    <Card>
      <Card.Body className="gap-3">
        <View className="gap-0.5">
          <Text className="text-base font-bold text-neutral-900 dark:text-white">
            SeekerGuard API Proxy
          </Text>
          <Text className="text-xs text-neutral-500 dark:text-neutral-400">
            CoinGecko API key stays strictly on the proxy server — never bundled in this APK.
          </Text>
        </View>

        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          className="rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
          onChangeText={setDraft}
          placeholder={DEFAULT_PROXY_URL}
          placeholderTextColor="#9CA3AF"
          value={draft}
        />

        <View className="flex-row gap-2">
          <Button className="flex-1" onPress={handleSaveAndTest} size="sm" variant="primary">
            <Button.Label>Save & Test Proxy</Button.Label>
          </Button>
          <Button
            onPress={() => {
              setDraft(DEFAULT_PROXY_URL)
              setProxyUrl(DEFAULT_PROXY_URL)
              setStatus('Reset to default proxy URL.')
            }}
            size="sm"
            variant="outline"
          >
            <Button.Label>Reset</Button.Label>
          </Button>
        </View>

        {status ? <Text className="text-xs text-emerald-600 dark:text-emerald-400">{status}</Text> : null}
      </Card.Body>
    </Card>
  )
}
