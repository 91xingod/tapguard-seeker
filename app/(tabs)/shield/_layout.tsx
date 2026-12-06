import { Stack } from 'expo-router'
import React from 'react'

export default function ShieldLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#090C12' } }}>
      <Stack.Screen name="index" />
    </Stack>
  )
}
