import React from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'

export function CoinGeckoBadge({ compact = false }: { compact?: boolean }) {
  return (
    <Pressable
      onPress={() => void Linking.openURL('https://www.coingecko.com/en/api')}
      style={({ pressed }) => [styles.pill, compact && styles.pillCompact, pressed && { opacity: 0.75 }]}
    >
      <View style={styles.dot} />
      <Text style={styles.text}>Data by CoinGecko API</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: 'rgba(141, 198, 71, 0.14)',
    borderColor: 'rgba(141, 198, 71, 0.4)',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillCompact: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#8DC647',
  },
  text: {
    color: '#B8E986',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
})
