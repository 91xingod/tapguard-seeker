import React from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { TokenShieldReport, formatUsdCompact, formatUsdPrice } from '@/lib/coingecko'
import { ParsedScanInput } from '@/lib/solana-pay'
import { ellipsify } from '@/utils/ellipsify'
import { CoinGeckoBadge } from './coingecko-badge'

interface ShieldVerdictCardProps {
  report: TokenShieldReport
  parsed: ParsedScanInput | null
  walletAddress?: string
  clusterName: string
  isConnecting: boolean
  isSigning: boolean
  isSending: boolean
  lastSignature: string | null
  lastTxSignature: string | null
  onConnectWallet: () => void
  onSignAttestation: () => void
  onExecuteSolanaPay: () => void
  onAddToWatchlist: () => void
}

export function ShieldVerdictCard({
  report,
  parsed,
  walletAddress,
  clusterName,
  isConnecting,
  isSigning,
  isSending,
  lastSignature,
  lastTxSignature,
  onConnectWallet,
  onSignAttestation,
  onExecuteSolanaPay,
  onAddToWatchlist,
}: ShieldVerdictCardProps) {
  const { verdict } = report
  const accentColor =
    verdict.level === 'SAFE' ? '#14F195' : verdict.level === 'CAUTION' ? '#F59E0B' : '#EF4444'
  const badgeBg =
    verdict.level === 'SAFE'
      ? 'rgba(20, 241, 149, 0.14)'
      : verdict.level === 'CAUTION'
        ? 'rgba(245, 158, 11, 0.16)'
        : 'rgba(239, 68, 68, 0.16)'

  const isSolanaPay = parsed?.kind === 'solana-pay' && Boolean(parsed.recipient)
  const isNativeSolPay = isSolanaPay && !parsed?.splToken
  const payAmount = parsed?.amount ?? 0
  const payUsd = payAmount > 0 ? payAmount * report.priceUsd : 0

  return (
    <View style={[styles.card, { borderColor: `${accentColor}55` }]}>
      {/* Top Header: Token + Verdict Pill */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <View style={styles.symbolRow}>
            <Text style={styles.symbol}>{report.symbol}</Text>
            <Text style={styles.price}>{formatUsdPrice(report.priceUsd)}</Text>
            <Text
              style={[
                styles.change,
                { color: report.priceChange24h >= 0 ? '#14F195' : '#FB7185' },
              ]}
            >
              {report.priceChange24h >= 0 ? '+' : ''}
              {report.priceChange24h.toFixed(2)}%
            </Text>
          </View>
          <Text style={styles.name} numberOfLines={1}>
            {report.name} · {ellipsify(report.mint, 6)}
          </Text>
        </View>

        <View style={[styles.scoreBadge, { backgroundColor: badgeBg, borderColor: accentColor }]}>
          <Text style={[styles.scoreNumber, { color: accentColor }]}>{verdict.score}</Text>
          <Text style={[styles.scoreLabel, { color: accentColor }]}>
            {verdict.level} · {verdict.grade}
          </Text>
        </View>
      </View>

      <Text style={styles.summary}>{verdict.summary}</Text>

      {/* Solana Pay Intent Breakdown */}
      {isSolanaPay ? (
        <View style={styles.payBox}>
          <Text style={styles.payTitle}>
            ⚡ SOLANA PAY REQUEST {parsed?.label ? `· ${parsed.label}` : ''}
          </Text>
          <View style={styles.payRow}>
            <Text style={styles.payMeta}>Recipient</Text>
            <Text style={styles.payVal}>{ellipsify(parsed?.recipient ?? '', 8)}</Text>
          </View>
          {payAmount > 0 ? (
            <View style={styles.payRow}>
              <Text style={styles.payMeta}>Amount</Text>
              <Text style={styles.payValHighlight}>
                {payAmount} {report.symbol} (≈ {formatUsdPrice(payUsd)})
              </Text>
            </View>
          ) : null}
          {parsed?.message ? (
            <View style={styles.payRow}>
              <Text style={styles.payMeta}>Memo</Text>
              <Text style={styles.payVal}>{parsed.message}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Key CoinGecko Metrics Grid */}
      <View style={styles.metricsGrid}>
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>DEX TVL</Text>
          <Text style={styles.metricValue}>{formatUsdCompact(report.totalReserveUsd)}</Text>
        </View>
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>24H VOL</Text>
          <Text style={styles.metricValue}>{formatUsdCompact(report.volume24hUsd)}</Text>
        </View>
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>FDV</Text>
          <Text style={styles.metricValue}>{formatUsdCompact(report.fdvUsd)}</Text>
        </View>
      </View>

      {/* 5-Factor Risk Breakdown */}
      <View style={styles.factorsBox}>
        <Text style={styles.sectionTitle}>5-FACTOR MICROSTRUCTURE AUDIT</Text>
        {verdict.factors.map((f) => {
          const barColor = f.status === 'good' ? '#14F195' : f.status === 'warn' ? '#F59E0B' : '#EF4444'
          return (
            <View key={f.label} style={styles.factorRow}>
              <View style={styles.factorTop}>
                <Text style={styles.factorLabel}>{f.label}</Text>
                <Text style={[styles.factorValue, { color: barColor }]}>{f.value}</Text>
              </View>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${Math.max(8, (f.score / 20) * 100)}%`, backgroundColor: barColor }]} />
              </View>
            </View>
          )
        })}
      </View>

      {/* Automated Warnings */}
      {verdict.warnings.length > 0 ? (
        <View style={styles.warnBox}>
          {verdict.warnings.map((w, idx) => (
            <Text key={idx} style={styles.warnText}>
              ⚠ {w}
            </Text>
          ))}
        </View>
      ) : null}

      {/* Top Solana DEX Pools */}
      {report.topPools.length > 0 ? (
        <View style={styles.poolsBox}>
          <Text style={styles.sectionTitle}>TOP SOLANA DEX POOLS</Text>
          {report.topPools.slice(0, 3).map((pool) => (
            <View key={pool.id} style={styles.poolRow}>
              <Text style={styles.poolName} numberOfLines={1}>
                {pool.dex} · {pool.name}
              </Text>
              <Text style={styles.poolTvl}>TVL {formatUsdCompact(pool.reserveUsd)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {/* Attribution */}
      <View style={styles.attrRow}>
        <CoinGeckoBadge compact />
        <Text style={styles.clusterPill}>{clusterName}</Text>
      </View>

      {/* Solana MWA Action Buttons */}
      <View style={styles.actionsBox}>
        {!walletAddress ? (
          <Pressable
            onPress={onConnectWallet}
            disabled={isConnecting}
            style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]}
          >
            {isConnecting ? (
              <ActivityIndicator color="#090C12" />
            ) : (
              <Text style={styles.primaryBtnText}>Connect Solana Wallet (MWA)</Text>
            )}
          </Pressable>
        ) : (
          <>
            {isNativeSolPay && payAmount > 0 ? (
              <Pressable
                onPress={onExecuteSolanaPay}
                disabled={isSending}
                style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]}
              >
                {isSending ? (
                  <ActivityIndicator color="#090C12" />
                ) : (
                  <Text style={styles.primaryBtnText}>
                    Pay {payAmount} SOL via MWA ({clusterName})
                  </Text>
                )}
              </Pressable>
            ) : null}

            <Pressable
              onPress={onSignAttestation}
              disabled={isSigning}
              style={({ pressed }) => [
                isNativeSolPay && payAmount > 0 ? styles.secondaryBtn : styles.primaryBtn,
                pressed && { opacity: 0.85 },
              ]}
            >
              {isSigning ? (
                <ActivityIndicator color={isNativeSolPay && payAmount > 0 ? '#14F195' : '#090C12'} />
              ) : (
                <Text
                  style={
                    isNativeSolPay && payAmount > 0 ? styles.secondaryBtnText : styles.primaryBtnText
                  }
                >
                  Sign Shield Attestation (MWA)
                </Text>
              )}
            </Pressable>
          </>
        )}

        <Pressable
          onPress={onAddToWatchlist}
          style={({ pressed }) => [styles.ghostBtn, pressed && { opacity: 0.75 }]}
        >
          <Text style={styles.ghostBtnText}>+ Watch Price Alert on Phone</Text>
        </Pressable>
      </View>

      {lastSignature ? (
        <View style={styles.receiptBox}>
          <Text style={styles.receiptTitle}>✓ MWA Signed Shield Attestation</Text>
          <Text style={styles.receiptSig} numberOfLines={2}>
            {lastSignature}
          </Text>
        </View>
      ) : null}

      {lastTxSignature ? (
        <View style={styles.receiptBox}>
          <Text style={styles.receiptTitle}>✓ Solana Pay Confirmed ({clusterName})</Text>
          <Text style={styles.receiptSig} numberOfLines={2}>
            Tx: {lastTxSignature}
          </Text>
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#111622',
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  symbolRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    flexWrap: 'wrap',
  },
  symbol: {
    color: '#F8FAFC',
    fontSize: 22,
    fontWeight: '800',
  },
  price: {
    color: '#E2E8F0',
    fontSize: 16,
    fontWeight: '700',
  },
  change: {
    fontSize: 13,
    fontWeight: '700',
  },
  name: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 2,
  },
  scoreBadge: {
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: 'center',
    minWidth: 84,
  },
  scoreNumber: {
    fontSize: 22,
    fontWeight: '900',
    lineHeight: 24,
  },
  scoreLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  summary: {
    color: '#CBD5E1',
    fontSize: 13,
    lineHeight: 19,
  },
  payBox: {
    backgroundColor: 'rgba(153, 69, 255, 0.12)',
    borderColor: 'rgba(153, 69, 255, 0.4)',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  payTitle: {
    color: '#D8B4FE',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  payRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  payMeta: {
    color: '#94A3B8',
    fontSize: 12,
  },
  payVal: {
    color: '#F1F5F9',
    fontSize: 12,
    fontWeight: '600',
  },
  payValHighlight: {
    color: '#14F195',
    fontSize: 13,
    fontWeight: '800',
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  metricCell: {
    flex: 1,
    backgroundColor: '#0B0F19',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  metricLabel: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  metricValue: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 3,
  },
  factorsBox: {
    gap: 8,
  },
  sectionTitle: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  factorRow: {
    gap: 4,
  },
  factorTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  factorLabel: {
    color: '#CBD5E1',
    fontSize: 12,
  },
  factorValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  barTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#1E293B',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 3,
  },
  warnBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderColor: 'rgba(239, 68, 68, 0.35)',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 4,
  },
  warnText: {
    color: '#FCA5A5',
    fontSize: 12,
    lineHeight: 17,
  },
  poolsBox: {
    gap: 6,
  },
  poolRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#0B0F19',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  poolName: {
    color: '#CBD5E1',
    fontSize: 12,
    flex: 1,
    marginRight: 8,
  },
  poolTvl: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '700',
  },
  attrRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  clusterPill: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: '#1E293B',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  actionsBox: {
    gap: 8,
  },
  primaryBtn: {
    backgroundColor: '#14F195',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#090C12',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: 'rgba(20, 241, 149, 0.12)',
    borderColor: '#14F195',
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: '#14F195',
    fontSize: 14,
    fontWeight: '800',
  },
  ghostBtn: {
    backgroundColor: '#1E293B',
    borderRadius: 14,
    paddingVertical: 11,
    alignItems: 'center',
  },
  ghostBtnText: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
  },
  receiptBox: {
    backgroundColor: 'rgba(20, 241, 149, 0.1)',
    borderColor: 'rgba(20, 241, 149, 0.35)',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 4,
  },
  receiptTitle: {
    color: '#14F195',
    fontSize: 12,
    fontWeight: '800',
  },
  receiptSig: {
    color: '#CBD5E1',
    fontSize: 11,
    fontFamily: 'SpaceMono',
  },
})
