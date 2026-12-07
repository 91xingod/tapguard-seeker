import React, { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import * as Haptics from 'expo-haptics'
import Snackbar from 'react-native-snackbar'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'
import { useCluster } from '@/components/cluster/cluster-provider'
import { useGetBalance } from '@/components/account/use-get-balance'
import { AppConfig } from '@/constants/app-config'
import { CoinGeckoBadge } from '@/components/tapguard/coingecko-badge'
import { fetchSolPriceUsd, formatUsdPrice } from '@/lib/coingecko'
import { ellipsify } from '@/utils/ellipsify'
import { lamportsToSol } from '@/utils/lamports-to-sol'
import { showError } from '@/utils/show-error'

export default function AccountScreen() {
  const { account, connect, disconnect, signIn } = useMobileWallet()
  const { selectedCluster, clusters, setSelectedCluster } = useCluster()
  const balanceQuery = useGetBalance({ address: account?.publicKey })

  const [solPriceUsd, setSolPriceUsd] = useState(0)
  const [isConnecting, setIsConnecting] = useState(false)
  const [siwsVerified, setSiwsVerified] = useState(false)

  useEffect(() => {
    void fetchSolPriceUsd().then(setSolPriceUsd)
  }, [])

  const solBalance = balanceQuery.data !== undefined ? lamportsToSol(balanceQuery.data) : 0
  const usdValue = solBalance * solPriceUsd

  async function handleConnect() {
    if (isConnecting) return
    setIsConnecting(true)
    try {
      await connect()
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    } catch (err) {
      showError('Could not connect wallet', err)
    } finally {
      setIsConnecting(false)
    }
  }

  async function handleSiwsVerify() {
    try {
      await signIn({
        uri: AppConfig.uri,
        statement: 'Sign in to TapGuard to verify Seeker wallet ownership (SIWS)',
      })
      setSiwsVerified(true)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      Snackbar.show({ text: 'SIWS Wallet Ownership Verified!', duration: Snackbar.LENGTH_SHORT })
    } catch (err) {
      showError('SIWS verification failed', err)
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Solana Wallet</Text>
            <Text style={styles.subtitle}>Mobile Wallet Adapter (MWA) · Seeker Ready</Text>
          </View>
          <CoinGeckoBadge compact />
        </View>

        {/* Cluster Switcher */}
        <View style={styles.clusterRow}>
          {clusters.map((c) => {
            const active = c.id === selectedCluster.id
            return (
              <Pressable
                key={c.id}
                onPress={() => {
                  void Haptics.selectionAsync()
                  setSelectedCluster(c)
                }}
                style={[styles.clusterBtn, active && styles.clusterBtnActive]}
              >
                <Text style={[styles.clusterText, active && styles.clusterTextActive]}>{c.name}</Text>
              </Pressable>
            )
          })}
        </View>

        {!account ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Connect a Solana Mobile Wallet</Text>
            <Text style={styles.emptySub}>
              Works with Seeker Seed Vault, Phantom, Solflare, or the Solana Mobile Fake Wallet on Android emulators.
            </Text>
            <Pressable
              onPress={() => void handleConnect()}
              disabled={isConnecting}
              style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]}
            >
              {isConnecting ? (
                <ActivityIndicator color="#090C12" />
              ) : (
                <Text style={styles.primaryBtnText}>Connect via MWA</Text>
              )}
            </Pressable>
          </View>
        ) : (
          <>
            {/* Balance Card */}
            <View style={styles.balanceCard}>
              <Text style={styles.addrText}>{ellipsify(account.publicKey.toString(), 8)}</Text>
              <Text style={styles.solText}>{solBalance.toFixed(4)} SOL</Text>
              <Text style={styles.usdText}>
                ≈ {formatUsdPrice(usdValue)} USD {solPriceUsd > 0 ? `(@ ${formatUsdPrice(solPriceUsd)}/SOL)` : ''}
              </Text>

              <View style={styles.actionGrid}>
                <Pressable onPress={() => router.push('/(tabs)/account/send')} style={styles.actionBtn}>
                  <Text style={styles.actionText}>Send</Text>
                </Pressable>
                <Pressable onPress={() => router.push('/(tabs)/account/receive')} style={styles.actionBtn}>
                  <Text style={styles.actionText}>Receive QR</Text>
                </Pressable>
                {selectedCluster.name === 'Devnet' ? (
                  <Pressable onPress={() => router.push('/(tabs)/account/airdrop')} style={styles.actionBtn}>
                    <Text style={styles.actionText}>Airdrop</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

            {/* Seeker Identity / SIWS Card */}
            <View style={styles.seekerCard}>
              <Text style={styles.seekerBadge}>SEEKER GENESIS TOKEN (SGT) & SIWS</Text>
              <Text style={styles.seekerTitle}>
                {siwsVerified ? '✓ SIWS Wallet Ownership Proven' : 'Prove Wallet Ownership (SIWS)'}
              </Text>
              <Text style={styles.seekerDesc}>
                Uses Sign-In With Solana (SIWS) via MWA. When connected to our server-side proxy (proxy/worker.js),
                it issues a single-use nonce and verifies Token-2022 Seeker Genesis Token (SGT) ownership on mainnet.
              </Text>
              <Pressable onPress={() => void handleSiwsVerify()} style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>
                  {siwsVerified ? 'Re-Verify SIWS Signature' : 'Sign In With Solana (MWA)'}
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={() => {
                setSiwsVerified(false)
                void disconnect()
              }}
              style={styles.disconnectBtn}
            >
              <Text style={styles.disconnectText}>Disconnect Wallet</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#090C12' },
  container: { padding: 16, gap: 14, paddingBottom: 32 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: '#F8FAFC', fontSize: 20, fontWeight: '900' },
  subtitle: { color: '#64748B', fontSize: 11, marginTop: 2 },
  clusterRow: { flexDirection: 'row', gap: 8 },
  clusterBtn: {
    flex: 1,
    backgroundColor: '#111622',
    borderColor: '#1E293B',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  clusterBtnActive: {
    backgroundColor: 'rgba(153, 69, 255, 0.18)',
    borderColor: '#9945FF',
  },
  clusterText: { color: '#94A3B8', fontSize: 12, fontWeight: '700' },
  clusterTextActive: { color: '#D8B4FE' },
  emptyCard: {
    backgroundColor: '#111622',
    borderColor: '#1E293B',
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  emptyTitle: { color: '#F8FAFC', fontSize: 18, fontWeight: '800' },
  emptySub: { color: '#94A3B8', fontSize: 13, lineHeight: 19 },
  primaryBtn: {
    backgroundColor: '#14F195',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#090C12', fontSize: 14, fontWeight: '800' },
  balanceCard: {
    backgroundColor: '#111622',
    borderColor: 'rgba(20, 241, 149, 0.35)',
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
    gap: 8,
  },
  addrText: { color: '#94A3B8', fontSize: 12, fontFamily: 'SpaceMono' },
  solText: { color: '#F8FAFC', fontSize: 32, fontWeight: '900' },
  usdText: { color: '#14F195', fontSize: 14, fontWeight: '700' },
  actionGrid: { flexDirection: 'row', gap: 8, marginTop: 8 },
  actionBtn: {
    flex: 1,
    backgroundColor: '#1E293B',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  actionText: { color: '#F8FAFC', fontSize: 13, fontWeight: '700' },
  seekerCard: {
    backgroundColor: 'rgba(153, 69, 255, 0.1)',
    borderColor: 'rgba(153, 69, 255, 0.4)',
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 8,
  },
  seekerBadge: { color: '#D8B4FE', fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  seekerTitle: { color: '#F8FAFC', fontSize: 15, fontWeight: '800' },
  seekerDesc: { color: '#CBD5E1', fontSize: 12, lineHeight: 18 },
  secondaryBtn: {
    backgroundColor: '#9945FF',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 4,
  },
  secondaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  disconnectBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderColor: 'rgba(239, 68, 68, 0.4)',
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  disconnectText: { color: '#FCA5A5', fontSize: 13, fontWeight: '800' },
})
