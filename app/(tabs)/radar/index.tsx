import React, { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { CoinGeckoBadge } from '@/components/tapguard/coingecko-badge'
import {
  SolanaPoolSummary,
  fetchNewSolanaPools,
  fetchTrendingSolanaPools,
  formatUsdCompact,
  formatUsdPrice,
  searchSolanaPools,
} from '@/lib/coingecko'

type FeedMode = 'trending' | 'new' | 'search'

export default function RadarScreen() {
  const [mode, setMode] = useState<FeedMode>('trending')
  const [query, setQuery] = useState('')
  const [pools, setPools] = useState<SolanaPoolSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadPools = useCallback(async (targetMode: FeedMode, searchQuery: string, isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      let data: SolanaPoolSummary[]
      if (targetMode === 'search' && searchQuery.trim()) {
        data = await searchSolanaPools(searchQuery.trim())
      } else if (targetMode === 'new') {
        data = await fetchNewSolanaPools()
      } else {
        data = await fetchTrendingSolanaPools()
      }
      setPools(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Solana pools')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadPools('trending', '')
  }, [loadPools])

  function handleSelectMode(next: FeedMode) {
    void Haptics.selectionAsync()
    setMode(next)
    if (next !== 'search') {
      void loadPools(next, '')
    }
  }

  function handleSearch() {
    if (!query.trim()) return
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    setMode('search')
    void loadPools('search', query)
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View>
            <Text style={styles.title}>Long-Tail Radar</Text>
            <Text style={styles.subtitle}>Live Solana DEX pools scored by TapGuard</Text>
          </View>
          <CoinGeckoBadge compact />
        </View>

        <View style={styles.searchRow}>
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={handleSearch}
            placeholder="Search token or mint (e.g. JUP, BONK, WIF)"
            placeholderTextColor="#64748B"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Pressable onPress={handleSearch} style={styles.searchBtn}>
            <Text style={styles.searchBtnText}>Go</Text>
          </Pressable>
        </View>

        <View style={styles.tabsRow}>
          {(['trending', 'new'] as const).map((m) => (
            <Pressable
              key={m}
              onPress={() => handleSelectMode(m)}
              style={[styles.tabPill, mode === m && styles.tabPillActive]}
            >
              <Text style={[styles.tabText, mode === m && styles.tabTextActive]}>
                {m === 'trending' ? 'Trending Pools' : 'New Launches'}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#14F195" />
          <Text style={styles.muted}>Scanning Solana DEX liquidity...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={() => void loadPools(mode, query)} style={styles.retryBtn}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={pools}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor="#14F195"
              onRefresh={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
                void loadPools(mode, query, true)
              }}
            />
          }
          renderItem={({ item }) => {
            const accent =
              item.verdict.level === 'SAFE'
                ? '#14F195'
                : item.verdict.level === 'CAUTION'
                  ? '#F59E0B'
                  : '#EF4444'
            return (
              <Pressable
                onPress={() => {
                  void Haptics.selectionAsync()
                  router.push({
                    pathname: '/(tabs)/shield',
                    params: { payload: item.baseMint },
                  })
                }}
                style={({ pressed }) => [styles.poolCard, pressed && { opacity: 0.82 }]}
              >
                <View style={styles.poolTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.poolName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={styles.poolDex}>{item.dex}</Text>
                  </View>
                  <View style={[styles.gradePill, { borderColor: accent }]}>
                    <Text style={[styles.gradeText, { color: accent }]}>
                      {item.verdict.grade} · {item.verdict.score}
                    </Text>
                  </View>
                </View>

                <View style={styles.poolStats}>
                  <View>
                    <Text style={styles.statLabel}>PRICE</Text>
                    <Text style={styles.statVal}>{formatUsdPrice(item.priceUsd)}</Text>
                  </View>
                  <View>
                    <Text style={styles.statLabel}>24H</Text>
                    <Text
                      style={[
                        styles.statVal,
                        { color: item.priceChange24h >= 0 ? '#14F195' : '#FB7185' },
                      ]}
                    >
                      {item.priceChange24h >= 0 ? '+' : ''}
                      {item.priceChange24h.toFixed(1)}%
                    </Text>
                  </View>
                  <View>
                    <Text style={styles.statLabel}>TVL</Text>
                    <Text style={styles.statVal}>{formatUsdCompact(item.reserveUsd)}</Text>
                  </View>
                  <View>
                    <Text style={styles.statLabel}>24H VOL</Text>
                    <Text style={styles.statVal}>{formatUsdCompact(item.volume24hUsd)}</Text>
                  </View>
                </View>
              </Pressable>
            )
          }}
        />
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#090C12' },
  header: { padding: 16, gap: 10, borderBottomWidth: 1, borderBottomColor: '#1E293B' },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: '#F8FAFC', fontSize: 20, fontWeight: '900' },
  subtitle: { color: '#64748B', fontSize: 11, marginTop: 2 },
  searchRow: { flexDirection: 'row', gap: 8 },
  searchInput: {
    flex: 1,
    backgroundColor: '#111622',
    borderColor: '#1E293B',
    borderWidth: 1,
    borderRadius: 12,
    color: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 12,
  },
  searchBtn: {
    backgroundColor: '#9945FF',
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  searchBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  tabsRow: { flexDirection: 'row', gap: 8 },
  tabPill: {
    flex: 1,
    backgroundColor: '#111622',
    borderColor: '#1E293B',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  tabPillActive: {
    backgroundColor: 'rgba(20, 241, 149, 0.14)',
    borderColor: '#14F195',
  },
  tabText: { color: '#94A3B8', fontSize: 12, fontWeight: '700' },
  tabTextActive: { color: '#14F195' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, padding: 24 },
  muted: { color: '#94A3B8', fontSize: 13 },
  errorText: { color: '#FCA5A5', fontSize: 13, textAlign: 'center' },
  retryBtn: { backgroundColor: '#1E293B', borderRadius: 10, paddingHorizontal: 18, paddingVertical: 8 },
  retryText: { color: '#F8FAFC', fontWeight: '700' },
  list: { padding: 16, gap: 10, paddingBottom: 32 },
  poolCard: {
    backgroundColor: '#111622',
    borderColor: '#1E293B',
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  poolTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  poolName: { color: '#F8FAFC', fontSize: 15, fontWeight: '800' },
  poolDex: { color: '#64748B', fontSize: 10, fontWeight: '700', marginTop: 2 },
  gradePill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: '#0B0F19',
  },
  gradeText: { fontSize: 11, fontWeight: '800' },
  poolStats: { flexDirection: 'row', justifyContent: 'space-between' },
  statLabel: { color: '#64748B', fontSize: 9, fontWeight: '700' },
  statVal: { color: '#E2E8F0', fontSize: 12, fontWeight: '700', marginTop: 2 },
})
