import React, { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useLocalSearchParams } from 'expo-router'
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Haptics from 'expo-haptics'
import Clipboard from '@react-native-clipboard/clipboard'
import Snackbar from 'react-native-snackbar'
import { PublicKey } from '@solana/web3.js'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useCluster } from '@/components/cluster/cluster-provider'
import { createTransaction } from '@/components/account/create-transaction'
import { CoinGeckoBadge } from '@/components/tapguard/coingecko-badge'
import { ShieldVerdictCard } from '@/components/tapguard/shield-verdict-card'
import { TokenShieldReport, fetchTokenShieldReport } from '@/lib/coingecko'
import {
  DEMO_QR_PRESETS,
  ParsedScanInput,
  WRAPPED_SOL_MINT,
  parseScanInput,
} from '@/lib/solana-pay'
import { loadWatchlist, saveWatchlist } from '@/lib/watchlist'
import { ellipsify } from '@/utils/ellipsify'
import { showError } from '@/utils/show-error'

export default function ShieldScreen() {
  const params = useLocalSearchParams<{ payload?: string }>()
  const { account, connect, signMessages, signAndSendTransactions, connection } = useMobileWallet()
  const { selectedCluster } = useCluster()

  const [permission, requestPermission] = useCameraPermissions()
  const [scannerOpen, setScannerOpen] = useState(false)
  const [torchOn, setTorchOn] = useState(false)

  const [inputText, setInputText] = useState(DEMO_QR_PRESETS[0].payload)
  const [parsed, setParsed] = useState<ParsedScanInput | null>(null)
  const [report, setReport] = useState<TokenShieldReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [isConnecting, setIsConnecting] = useState(false)
  const [isSigning, setIsSigning] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [lastSignature, setLastSignature] = useState<string | null>(null)
  const [lastTxSignature, setLastTxSignature] = useState<string | null>(null)

  const runShieldAudit = useCallback(async (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) return
    setInputText(trimmed)
    setLoading(true)
    setErrorMsg(null)
    setLastSignature(null)
    setLastTxSignature(null)

    try {
      const parsedInput = parseScanInput(trimmed)
      setParsed(parsedInput)

      if (parsedInput.kind === 'unknown') {
        throw new Error('Enter or scan a valid Solana Pay URI (solana:...) or SPL token mint address.')
      }

      const targetMint = parsedInput.splToken ?? WRAPPED_SOL_MINT
      const fetched = await fetchTokenShieldReport(targetMint)
      setReport(fetched)

      if (fetched.verdict.level === 'SAFE') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      } else if (fetched.verdict.level === 'CAUTION') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
      } else {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      }
    } catch (err) {
      setReport(null)
      setErrorMsg(err instanceof Error ? err.message : 'Failed to fetch live CoinGecko shield report.')
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    } finally {
      setLoading(false)
    }
  }, [])

  // Auto-run initial audit or handle payload passed from Radar tab
  useEffect(() => {
    if (params.payload && typeof params.payload === 'string') {
      void runShieldAudit(params.payload)
    } else {
      void runShieldAudit(DEMO_QR_PRESETS[0].payload)
    }
  }, [params.payload, runShieldAudit])

  async function handleOpenCamera() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    if (!permission?.granted) {
      const next = await requestPermission()
      if (!next.granted) {
        Snackbar.show({
          text: 'Camera permission denied — use Paste or Demo QR presets below.',
          duration: Snackbar.LENGTH_LONG,
        })
        return
      }
    }
    setScannerOpen(true)
  }

  async function handlePasteClipboard() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    const clip = await Clipboard.getString()
    if (!clip.trim()) {
      Snackbar.show({ text: 'Clipboard is empty', duration: Snackbar.LENGTH_SHORT })
      return
    }
    void runShieldAudit(clip)
  }

  async function handleConnectWallet() {
    if (isConnecting) return
    setIsConnecting(true)
    try {
      await connect()
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      Snackbar.show({ text: 'Solana Mobile Wallet connected', duration: Snackbar.LENGTH_SHORT })
    } catch (err) {
      showError('Wallet connect failed', err)
    } finally {
      setIsConnecting(false)
    }
  }

  async function handleSignAttestation() {
    if (!account || !report || isSigning) return
    setIsSigning(true)
    try {
      const msg = [
        'TapGuard Shield Attestation',
        `Token: ${report.symbol} (${report.mint})`,
        `CoinGecko Price: $${report.priceUsd}`,
        `Shield Score: ${report.verdict.score}/100 (${report.verdict.level})`,
        `Cluster: ${selectedCluster.name}`,
        `Timestamp: ${new Date().toISOString()}`,
      ].join('\n')

      const sig = await signMessages(new TextEncoder().encode(msg))
      // MWA signMessages returns signed_payload = messageBytes || 64-byte Ed25519 signature
      const ed25519Bytes = sig.length > 64 ? sig.slice(sig.length - 64) : sig
      const sigHex = Buffer.from(ed25519Bytes).toString('hex')
      setLastSignature(sigHex)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      Snackbar.show({
        text: `Signed Shield receipt with ${ellipsify(account.publicKey.toString(), 6)}`,
        duration: Snackbar.LENGTH_SHORT,
      })
    } catch (err) {
      showError('MWA Sign failed', err)
    } finally {
      setIsSigning(false)
    }
  }

  async function handleExecuteSolanaPay() {
    if (!account || !parsed?.recipient || !parsed.amount || isSending) return
    setIsSending(true)
    try {
      const balanceLamports = await connection.getBalance(account.publicKey)
      const neededLamports = Math.ceil(parsed.amount * 1_000_000_000) + 5000
      if (balanceLamports < neededLamports) {
        Snackbar.show({
          text: `Insufficient ${selectedCluster.name} SOL (${(balanceLamports / 1e9).toFixed(4)} SOL). Use Wallet → Airdrop first, or test gasless Sign Shield Attestation.`,
          duration: Snackbar.LENGTH_LONG,
        })
        return
      }
      const destination = new PublicKey(parsed.recipient)
      const { transaction, latestBlockhash, minContextSlot } = await createTransaction({
        address: account.publicKey,
        destination,
        amount: parsed.amount,
        connection,
      })

      const signature = await signAndSendTransactions(transaction, minContextSlot)
      await connection.confirmTransaction({ signature, ...latestBlockhash }, 'confirmed')
      setLastTxSignature(signature)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      Snackbar.show({
        text: `Sent ${parsed.amount} SOL on ${selectedCluster.name}!`,
        duration: Snackbar.LENGTH_LONG,
      })
    } catch (err) {
      showError('Solana Pay transfer failed', err)
    } finally {
      setIsSending(false)
    }
  }

  async function handleAddToWatchlist() {
    if (!report) return
    const existing = await loadWatchlist()
    const targetPrice = Number((report.priceUsd * 1.05).toPrecision(5))
    const next = [
      {
        mint: report.mint,
        symbol: report.symbol,
        name: report.name,
        targetPriceUsd: targetPrice,
        direction: 'above' as const,
        lastPriceUsd: report.priceUsd,
        addedAt: new Date().toISOString(),
      },
      ...existing.filter((x) => x.mint !== report.mint),
    ]
    await saveWatchlist(next)
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    Snackbar.show({
      text: `Watching ${report.symbol} (+5% alert saved)`,
      duration: Snackbar.LENGTH_SHORT,
    })
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        {/* Top App Bar */}
        <View style={styles.topBar}>
          <View>
            <Text style={styles.brand}>TAPGUARD</Text>
            <Text style={styles.tagline}>Solana Pay & Long-Tail Shield for Seeker</Text>
          </View>
          <Pressable
            onPress={() => {
              if (!account) void handleConnectWallet()
            }}
            style={({ pressed }) => [
              styles.walletChip,
              account && styles.walletChipConnected,
              pressed && { opacity: 0.8 },
            ]}
          >
            <View style={[styles.statusDot, { backgroundColor: account ? '#14F195' : '#F59E0B' }]} />
            <Text style={styles.walletChipText}>
              {account ? ellipsify(account.publicKey.toString(), 4) : isConnecting ? '...' : 'Connect MWA'}
            </Text>
          </Pressable>
        </View>

        {/* Primary Phone-Native Action: Camera QR Scanner */}
        <View style={styles.scannerBanner}>
          <View style={styles.scannerRow}>
            <Pressable
              onPress={() => void handleOpenCamera()}
              style={({ pressed }) => [styles.scanBtn, pressed && { opacity: 0.88 }]}
            >
              <Text style={styles.scanBtnTitle}>Scan Solana Pay / Mint QR</Text>
              <Text style={styles.scanBtnSub}>Instant CoinGecko risk check before signing</Text>
            </Pressable>

            <Pressable
              onPress={() => void handlePasteClipboard()}
              style={({ pressed }) => [styles.pasteBtn, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.pasteBtnText}>Paste</Text>
            </Pressable>
          </View>

          {/* Manual Input */}
          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={inputText}
              onChangeText={setInputText}
              placeholder="solana:... or SPL token mint address"
              placeholderTextColor="#64748B"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Pressable
              onPress={() => void runShieldAudit(inputText)}
              disabled={loading}
              style={({ pressed }) => [styles.checkBtn, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.checkBtnText}>{loading ? '...' : 'Audit'}</Text>
            </Pressable>
          </View>

          {/* One-Tap Demo QR Presets (Great for Emulator & Fast Judging) */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetsRow}>
            {DEMO_QR_PRESETS.map((preset) => (
              <Pressable
                key={preset.id}
                onPress={() => {
                  void Haptics.selectionAsync()
                  void runShieldAudit(preset.payload)
                }}
                style={({ pressed }) => [styles.presetChip, pressed && { opacity: 0.8 }]}
              >
                <Text style={styles.presetBadge}>{preset.badge}</Text>
                <Text style={styles.presetTitle}>{preset.title}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Live Audit Result */}
        {loading ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="large" color="#14F195" />
            <Text style={styles.loadingText}>Querying live CoinGecko Solana DEX pools...</Text>
            <CoinGeckoBadge compact />
          </View>
        ) : errorMsg ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorTitle}>Audit Failed</Text>
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        ) : report ? (
          <ShieldVerdictCard
            report={report}
            parsed={parsed}
            walletAddress={account?.publicKey.toString()}
            clusterName={selectedCluster.name}
            isConnecting={isConnecting}
            isSigning={isSigning}
            isSending={isSending}
            lastSignature={lastSignature}
            lastTxSignature={lastTxSignature}
            onConnectWallet={() => void handleConnectWallet()}
            onSignAttestation={() => void handleSignAttestation()}
            onExecuteSolanaPay={() => void handleExecuteSolanaPay()}
            onAddToWatchlist={() => void handleAddToWatchlist()}
          />
        ) : null}
      </ScrollView>

      {/* Native Android Camera QR Scanner Modal */}
      <Modal visible={scannerOpen} animationType="slide" onRequestClose={() => setScannerOpen(false)}>
        <View style={styles.cameraContainer}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torchOn}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => {
              if (!data) return
              setScannerOpen(false)
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
              void runShieldAudit(data)
            }}
          />
          <SafeAreaView style={styles.cameraOverlay}>
            <View style={styles.cameraHeader}>
              <Text style={styles.cameraTitle}>Point at Solana Pay or Token QR</Text>
              <Pressable onPress={() => setScannerOpen(false)} style={styles.cameraCloseBtn}>
                <Text style={styles.cameraCloseText}>Close</Text>
              </Pressable>
            </View>
            <View style={styles.reticle} />
            <View style={styles.cameraFooter}>
              <Pressable onPress={() => setTorchOn((v) => !v)} style={styles.torchBtn}>
                <Text style={styles.torchBtnText}>{torchOn ? 'Flashlight: ON' : 'Flashlight: OFF'}</Text>
              </Pressable>
            </View>
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#090C12',
  },
  container: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: {
    color: '#F8FAFC',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  tagline: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
  },
  walletChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#151B2B',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  walletChipConnected: {
    borderColor: 'rgba(20, 241, 149, 0.5)',
    backgroundColor: 'rgba(20, 241, 149, 0.1)',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  walletChipText: {
    color: '#F1F5F9',
    fontSize: 12,
    fontWeight: '700',
  },
  scannerBanner: {
    backgroundColor: '#111622',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 12,
    gap: 10,
  },
  scannerRow: {
    flexDirection: 'row',
    gap: 8,
  },
  scanBtn: {
    flex: 1,
    backgroundColor: '#9945FF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  scanBtnTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  scanBtnSub: {
    color: '#E9D5FF',
    fontSize: 11,
    marginTop: 2,
  },
  pasteBtn: {
    backgroundColor: '#1E293B',
    borderRadius: 14,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pasteBtnText: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: '#0B0F19',
    borderColor: '#1E293B',
    borderWidth: 1,
    borderRadius: 12,
    color: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 12,
  },
  checkBtn: {
    backgroundColor: '#14F195',
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  checkBtnText: {
    color: '#090C12',
    fontSize: 13,
    fontWeight: '800',
  },
  presetsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  presetChip: {
    backgroundColor: '#0B0F19',
    borderColor: '#1E293B',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  presetBadge: {
    color: '#14F195',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  presetTitle: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  loadingCard: {
    backgroundColor: '#111622',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 28,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: '#94A3B8',
    fontSize: 13,
  },
  errorCard: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderColor: 'rgba(239, 68, 68, 0.4)',
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 4,
  },
  errorTitle: {
    color: '#FCA5A5',
    fontSize: 14,
    fontWeight: '800',
  },
  errorText: {
    color: '#FECACA',
    fontSize: 12,
    lineHeight: 18,
  },
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  cameraOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 20,
  },
  cameraHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(9, 12, 18, 0.72)',
    borderRadius: 14,
    padding: 12,
  },
  cameraTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  cameraCloseBtn: {
    backgroundColor: '#EF4444',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  cameraCloseText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  reticle: {
    width: 240,
    height: 240,
    alignSelf: 'center',
    borderWidth: 2.5,
    borderColor: '#14F195',
    borderRadius: 24,
    backgroundColor: 'transparent',
  },
  cameraFooter: {
    alignItems: 'center',
  },
  torchBtn: {
    backgroundColor: 'rgba(9, 12, 18, 0.78)',
    borderColor: '#334155',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  torchBtnText: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
})
