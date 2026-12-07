import { AppButton } from '@/components/app-button'
import { AppView } from '@/components/app-view'
import { AppText } from '@/components/app-text'
import { PublicKey } from '@solana/web3.js'
import { AppQrCode } from '@/components/app-qr-code'
import Clipboard from '@react-native-clipboard/clipboard'
import Snackbar from 'react-native-snackbar'
import { buildSolanaPayUri } from '@/lib/solana-pay'

export function AccountFeatureReceive({ address }: { address: PublicKey }) {
  const solanaPayUri = buildSolanaPayUri({
    recipient: address.toString(),
    label: 'TapGuard Wallet',
  })

  return (
    <AppView style={{ gap: 16 }}>
      <AppText type="subtitle">Scan with TapGuard or any Solana Pay wallet:</AppText>
      <AppView style={{ alignItems: 'center', gap: 16 }}>
        <AppText type="defaultSemiBold" style={{ textAlign: 'center', fontFamily: 'SpaceMono', fontSize: 12 }}>
          {address.toString()}
        </AppText>
        <AppButton
          onPress={() => {
            Clipboard.setString(address.toString())
            Snackbar.show({ text: 'Wallet address copied', duration: Snackbar.LENGTH_SHORT })
          }}
        >
          Copy Address
        </AppButton>
        <AppQrCode value={solanaPayUri} />
      </AppView>
    </AppView>
  )
}
