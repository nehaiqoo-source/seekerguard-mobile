import Ionicons from '@expo/vector-icons/Ionicons'
import { useStore } from '@nanostores/react'
import { getAddMemoInstruction } from '@solana-program/memo'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Haptics from 'expo-haptics'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Text, TextInput, View } from 'react-native'

import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { fetchTokenAudit, parseScannedPayload } from './data-access/guard-api'
import { $pendingScanMint, $watchlist, addToWatchlist, removeFromWatchlist } from './data-access/guard-store'
import type { TokenAuditReport } from './data-access/guard-types'
import { GuardUiAnimatedShield, GuardUiLaserOverlay } from './ui/guard-ui-animations'
import { GuardUiAuditReport } from './ui/guard-ui-audit-report'

const SAMPLE_TOKENS = [
  { label: 'BONK (Safe)', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
  { label: 'JUP (Safe)', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { label: 'USDC (Safe)', mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
]

export function GuardFeatureScan() {
  const { account, sendTransactions } = useMobileWallet()
  const watchlist = useStore($watchlist)
  const pendingMint = useStore($pendingScanMint)

  const [permission, requestPermission] = useCameraPermissions()
  const [scannerOpen, setScannerOpen] = useState(false)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<TokenAuditReport | null>(null)
  const [isRecording, setIsRecording] = useState(false)
  const [attestSig, setAttestSig] = useState<string | null>(null)

  useEffect(() => {
    if (pendingMint) {
      $pendingScanMint.set(null)
      setInput(pendingMint)
      void runAudit(pendingMint)
    }
  }, [pendingMint])

  async function runAudit(rawPayload: string) {
    const parsed = parseScannedPayload(rawPayload)
    if (!parsed.mint) {
      setError('Could not find a valid Solana mint address or Solana Pay QR URI.')
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      return
    }

    setError(null)
    setAttestSig(null)
    setLoading(true)
    try {
      const result = await fetchTokenAudit(parsed.mint)
      setReport(result)

      if (result.verdict === 'DANGER') {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      } else if (result.verdict === 'CAUTION') {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
      } else {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      }
    } catch (err) {
      setReport(null)
      setError(err instanceof Error ? err.message : 'Failed to reach SeekerGuard proxy.')
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    } finally {
      setLoading(false)
    }
  }

  async function handleOpenCamera() {
    if (!permission?.granted) {
      const next = await requestPermission()
      if (!next.granted) {
        setError('Camera permission is required to scan Solana QR codes.')
        return
      }
    }
    setScannerOpen((prev) => !prev)
  }

  async function handleRecordOnChain() {
    if (!report || !account) return
    setIsRecording(true)
    setError(null)
    try {
      const memo = `SeekerGuard:${report.verdict}:${report.address}:score=${report.riskScore}`
      const sig = await sendTransactions([getAddMemoInstruction({ memo })])
      setAttestSig(String(sig))
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet cancelled or transaction failed.')
    } finally {
      setIsRecording(false)
    }
  }

  const isWatched = report ? watchlist.some((t) => t.address === report.address) : false

  return (
    <ShellUiPage>
      <View className="items-center gap-1 pt-1">
        <GuardUiAnimatedShield scanning={loading || scannerOpen} verdict={report?.verdict ?? null} />
        <Text className="text-center text-2xl font-extrabold text-neutral-900 dark:text-white">
          SeekerGuard Scan
        </Text>
        <Text className="text-center text-sm text-neutral-500 dark:text-neutral-400">
          Scan any Solana Pay QR or token mint before you buy. Instant rug-pull & impersonator check powered by CoinGecko.
        </Text>
      </View>

      {/* Camera QR Scanner */}
      <Card>
        <Card.Body className="gap-3">
          <Button onPress={handleOpenCamera} variant="primary">
            <View className="flex-row items-center gap-2">
              <Ionicons color="#FFFFFF" name={scannerOpen ? 'close-circle-outline' : 'qr-code-outline'} size={20} />
              <Button.Label>{scannerOpen ? 'Close QR Camera' : 'Scan Token / Solana Pay QR'}</Button.Label>
            </View>
          </Button>

          {scannerOpen ? (
            <View className="relative h-64 overflow-hidden rounded-xl border border-emerald-500/50">
              <CameraView
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={({ data }) => {
                  setScannerOpen(false)
                  setInput(data)
                  void runAudit(data)
                }}
                style={{ flex: 1 }}
              />
              <GuardUiLaserOverlay />
            </View>
          ) : null}

          <View className="gap-2">
            <Text className="text-xs font-semibold uppercase text-neutral-500 dark:text-neutral-400">
              Or Paste Mint Address / Solana Pay URI
            </Text>
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              className="rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
              onChangeText={setInput}
              placeholder="Paste Solana mint address or solana:... URI"
              placeholderTextColor="#9CA3AF"
              value={input}
            />
            <Button isDisabled={loading || !input.trim()} onPress={() => runAudit(input)} variant="secondary">
              <View className="flex-row items-center gap-2">
                {loading ? <ActivityIndicator size="small" /> : <Ionicons color="#10B981" name="shield-outline" size={18} />}
                <Button.Label>{loading ? 'Auditing on CoinGecko...' : 'Run Security Audit'}</Button.Label>
              </View>
            </Button>
          </View>

          {/* Quick Demo Chips */}
          <View className="flex-row flex-wrap gap-2 pt-1">
            {SAMPLE_TOKENS.map((sample) => (
              <Button
                key={sample.mint}
                onPress={() => {
                  setInput(sample.mint)
                  void runAudit(sample.mint)
                }}
                size="sm"
                variant="outline"
              >
                <Button.Label>{sample.label}</Button.Label>
              </Button>
            ))}
          </View>
        </Card.Body>
      </Card>

      {error ? (
        <Card className="border border-red-500/40 bg-red-500/10">
          <Card.Body>
            <Text className="text-sm font-medium text-red-600 dark:text-red-400">{error}</Text>
          </Card.Body>
        </Card>
      ) : null}

      {report ? (
        <GuardUiAuditReport
          isRecordingOnChain={isRecording}
          isWatched={isWatched}
          onChainSignature={attestSig}
          onRecordOnChain={handleRecordOnChain}
          onToggleWatchlist={() => {
            if (isWatched) {
              removeFromWatchlist(report.address)
            } else {
              addToWatchlist({
                address: report.address,
                symbol: report.token.symbol,
                name: report.token.name,
                addedAt: new Date().toISOString(),
                lastRiskScore: report.riskScore,
              })
            }
          }}
          report={report}
          walletConnected={Boolean(account)}
        />
      ) : null}
    </ShellUiPage>
  )
}
