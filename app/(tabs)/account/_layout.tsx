import { Stack } from 'expo-router'

export default function Layout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: '#0D111A' },
        headerTintColor: '#F8FAFC',
        headerShadowVisible: false,
        contentStyle: { backgroundColor: '#090C12' },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="airdrop" options={{ headerTitle: 'Devnet Airdrop' }} />
      <Stack.Screen name="send" options={{ headerTitle: 'Send SOL' }} />
      <Stack.Screen name="receive" options={{ headerTitle: 'Receive (Solana Pay QR)' }} />
    </Stack>
  )
}
