import { AppButton } from '@/components/app-button'
import { AppView } from '@/components/app-view'
import { AppText } from '@/components/app-text'
import { PublicKey } from '@solana/web3.js'
import { ActivityIndicator, TextInput, View } from 'react-native'
import React, { useState } from 'react'
import Snackbar from 'react-native-snackbar'
import { useTransferSol } from '@/components/account/use-transfer-sol'
import { isValidSolanaAddress } from '@/lib/solana-pay'

export function AccountFeatureSend({ address }: { address: PublicKey }) {
  const transferSol = useTransferSol({ address })
  const [destinationAddress, setDestinationAddress] = useState('')
  const [amount, setAmount] = useState('0.05')
  const [validationError, setValidationError] = useState<string | null>(null)

  function handleSend() {
    setValidationError(null)
    const parsedAmount = Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setValidationError('Enter a valid positive SOL amount.')
      return
    }
    if (!isValidSolanaAddress(destinationAddress)) {
      setValidationError('Enter a valid Solana recipient address.')
      return
    }
    transferSol
      .mutateAsync({ amount: parsedAmount, destination: new PublicKey(destinationAddress.trim()) })
      .then((sig) => {
        Snackbar.show({ text: `Sent ${parsedAmount} SOL (tx: ${sig.slice(0, 8)}...)`, duration: Snackbar.LENGTH_LONG })
      })
      .catch((err) => {
        setValidationError(err instanceof Error ? err.message : 'Transaction failed')
      })
  }

  return (
    <AppView style={{ gap: 16 }}>
      <AppText type="subtitle">Send SOL from your connected MWA wallet.</AppText>
      {transferSol.isPending ? (
        <ActivityIndicator color="#14F195" />
      ) : (
        <View style={{ gap: 14 }}>
          <AppText>Amount (SOL)</AppText>
          <TextInput
            style={{
              backgroundColor: '#111622',
              color: '#F8FAFC',
              borderColor: '#334155',
              borderWidth: 1,
              borderRadius: 14,
              paddingHorizontal: 14,
              paddingVertical: 10,
            }}
            value={amount}
            onChangeText={setAmount}
            keyboardType="numeric"
          />
          <AppText>Destination Address</AppText>
          <TextInput
            style={{
              backgroundColor: '#111622',
              color: '#F8FAFC',
              borderColor: '#334155',
              borderWidth: 1,
              borderRadius: 14,
              paddingHorizontal: 14,
              paddingVertical: 10,
            }}
            value={destinationAddress}
            onChangeText={setDestinationAddress}
            placeholder="Base58 Solana public key"
            placeholderTextColor="#64748B"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <AppButton disabled={transferSol.isPending} onPress={handleSend} variant="filled">
            Send SOL via MWA
          </AppButton>
        </View>
      )}
      {validationError ? <AppText style={{ color: '#FCA5A5', fontSize: 12 }}>{validationError}</AppText> : null}
    </AppView>
  )
}
