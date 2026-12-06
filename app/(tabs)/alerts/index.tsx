import React, { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import * as Haptics from 'expo-haptics'
import Snackbar from 'react-native-snackbar'
import { CoinGeckoBadge } from '@/components/tapguard/coingecko-badge'
import { fetchTokenShieldReport, formatUsdPrice } from '@/lib/coingecko'
import { WatchlistItem, isAlertTriggered, loadWatchlist, saveWatchlist } from '@/lib/watchlist'

export default function AlertsScreen() {
  const [items, setItems] = useState<WatchlistItem[]>([])
  const [livePrices, setLivePrices] = useState<Record<string, number>>({})
  const [checking, setChecking] = useState(false)
  const [triggeredBanner, setTriggeredBanner] = useState<string | null>(null)

  const refreshWatchlist = useCallback(async (triggerHaptic = false) => {
    setChecking(true)
    const list = await loadWatchlist()
    setItems(list)

    const updatedPrices: Record<string, number> = {}
    const triggeredSymbols: string[] = []

    await Promise.all(
      list.map(async (item) => {
        try {
          const report = await fetchTokenShieldReport(item.mint)
          updatedPrices[item.mint] = report.priceUsd
          if (isAlertTriggered(item, report.priceUsd)) {
            triggeredSymbols.push(`${item.symbol} @ ${formatUsdPrice(report.priceUsd)}`)
          }
        } catch {
          // keep last known price if rate-limited
        }
      }),
    )

    setLivePrices(updatedPrices)
    setChecking(false)

    if (triggeredSymbols.length > 0) {
      setTriggeredBanner(`Price Alert Triggered: ${triggeredSymbols.join(' · ')}`)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
    } else if (triggerHaptic) {
      setTriggeredBanner(null)
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      Snackbar.show({ text: 'Live CoinGecko prices synced — no alerts crossed yet', duration: Snackbar.LENGTH_SHORT })
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      void refreshWatchlist(false)
    }, [refreshWatchlist]),
  )

  async function handleRemove(mint: string) {
    const next = items.filter((x) => x.mint !== mint)
    setItems(next)
    await saveWatchlist(next)
    void Haptics.selectionAsync()
  }

  function handleTestAlert() {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
    setTriggeredBanner('Test Mobile Alert: Haptic + On-Device Price Trigger Active!')
    Snackbar.show({
      text: 'TapGuard Pocket Alert triggered!',
      duration: Snackbar.LENGTH_SHORT,
    })
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Pocket Alerts</Text>
            <Text style={styles.subtitle}>On-device price watchlist & haptic triggers</Text>
          </View>
          <CoinGeckoBadge compact />
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => void refreshWatchlist(true)}
            disabled={checking}
            style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]}
          >
            {checking ? (
              <ActivityIndicator color="#090C12" />
            ) : (
              <Text style={styles.primaryBtnText}>Sync Live Prices</Text>
            )}
          </Pressable>
          <Pressable
            onPress={handleTestAlert}
            style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.secondaryBtnText}>Test Haptic Alert</Text>
          </Pressable>
        </View>

        {triggeredBanner ? (
          <View style={styles.alertBanner}>
            <Text style={styles.alertBannerText}>🔔 {triggeredBanner}</Text>
          </View>
        ) : null}

        {items.map((item) => {
          const live = livePrices[item.mint] ?? item.lastPriceUsd
          const hit = isAlertTriggered(item, live)
          return (
            <View key={item.mint} style={[styles.card, hit && styles.cardTriggered]}>
              <View style={styles.cardTop}>
                <View>
                  <Text style={styles.symbol}>{item.symbol}</Text>
                  <Text style={styles.name}>{item.name}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.price}>{live > 0 ? formatUsdPrice(live) : '...'}</Text>
                  <Text style={[styles.target, hit && { color: '#14F195' }]}>
                    Alert {item.direction === 'above' ? '≥' : '≤'} {formatUsdPrice(item.targetPriceUsd)}
                  </Text>
                </View>
              </View>

              <View style={styles.cardActions}>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/(tabs)/shield',
                      params: { payload: item.mint },
                    })
                  }
                  style={styles.smallBtn}
                >
                  <Text style={styles.smallBtnText}>Open in Shield</Text>
                </Pressable>
                <Pressable onPress={() => void handleRemove(item.mint)} style={styles.removeBtn}>
                  <Text style={styles.removeBtnText}>Remove</Text>
                </Pressable>
              </View>
            </View>
          )
        })}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#090C12' },
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: '#F8FAFC', fontSize: 20, fontWeight: '900' },
  subtitle: { color: '#64748B', fontSize: 11, marginTop: 2 },
  actionsRow: { flexDirection: 'row', gap: 8 },
  primaryBtn: {
    flex: 1,
    backgroundColor: '#14F195',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#090C12', fontSize: 13, fontWeight: '800' },
  secondaryBtn: {
    flex: 1,
    backgroundColor: '#1E293B',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#E2E8F0', fontSize: 13, fontWeight: '700' },
  alertBanner: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  alertBannerText: { color: '#FDE68A', fontSize: 13, fontWeight: '800' },
  card: {
    backgroundColor: '#111622',
    borderColor: '#1E293B',
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  cardTriggered: {
    borderColor: '#14F195',
    backgroundColor: 'rgba(20, 241, 149, 0.08)',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  symbol: { color: '#F8FAFC', fontSize: 17, fontWeight: '800' },
  name: { color: '#64748B', fontSize: 12 },
  price: { color: '#F8FAFC', fontSize: 16, fontWeight: '800' },
  target: { color: '#94A3B8', fontSize: 11, marginTop: 2 },
  cardActions: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  smallBtn: {
    flex: 1,
    backgroundColor: '#1E293B',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  smallBtnText: { color: '#E2E8F0', fontSize: 12, fontWeight: '700' },
  removeBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: 'center',
  },
  removeBtnText: { color: '#FCA5A5', fontSize: 12, fontWeight: '700' },
})
