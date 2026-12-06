# 🛡️ TapGuard — Solana Pay & Long-Tail Token Shield for Seeker

Built for **Long Tail: Seeker Mobile Apps with CoinGecko Data** (CoinGecko API × Solana Mobile).

- **Installable Android APK**: [Download tapguard-seeker-v1.0.0.apk (GitHub Release)](https://github.com/91xingod/tapguard-seeker/releases/tag/v1.0.0)
- **Demo Video (< 3 min)**: [Download tapguard-demo.mp4 (GitHub Release)](https://github.com/91xingod/tapguard-seeker/releases/tag/v1.0.0)
- **Source Code**: https://github.com/91xingod/tapguard-seeker

---

## 📸 Live Android Screenshots (Tested on Android 15 + Solana Mobile Fake Wallet)

| Shield Audit + MWA Signed Receipt | Long-Tail Solana DEX Radar | Pocket Price Alerts | Solana MWA Wallet & SIWS |
| :---: | :---: | :---: | :---: |
| ![Shield Signed](docs/screenshots/01-shield-mwa-signed.png) | ![Radar](docs/screenshots/02-long-tail-radar.png) | ![Alerts](docs/screenshots/03-pocket-alerts.png) | ![Wallet](docs/screenshots/04-wallet-siws.png) |

**TapGuard** is a native Android app (Expo + React Native) built specifically for **Solana Seeker** that solves a phone-first problem: before you approve a **Solana Pay QR code** or buy a **long-tail SPL token** on mobile, TapGuard scans the QR with your phone camera, runs a live **5-factor CoinGecko DEX liquidity & microstructure audit**, gives instant **tactile haptic feedback** (Safe / Caution / Danger), and lets you **sign a Shield Attestation or execute the Solana Pay transfer via Mobile Wallet Adapter (MWA)**.

> **Data Attribution**: All live token prices, Solana DEX pool reserves, 24h volume, orderflow, and trending/new pool feeds are powered by **Data by CoinGecko API**.

---

## 📱 Why This Only Makes Sense on a Phone

1. **Camera QR Scanner (`expo-camera`)**: Point your phone at any **Solana Pay QR (`solana:<recipient>?amount=...&spl-token=...`)** or **SPL token mint QR** at a meetup, café, or screen — with flashlight toggle and instant clipboard paste.
2. **Tactile Haptic Risk Alerts (`expo-haptics`)**: Feel the verdict immediately — crisp success tap for deep-liquidity tokens (`SAFE`), warning pulse for `CAUTION`, and heavy error buzz for thin/risky long-tail tokens (`DANGER`).
3. **One-Tap Solana Mobile Wallet Adapter (MWA)**: Connect Seeker Seed Vault, Phantom, Solflare, or the official Solana Mobile Fake Wallet directly from the audit card to sign cryptographic Shield Attestations (`signMessages`) or send SOL (`signAndSendTransactions`).
4. **Pocket Price-Alert Watchlist (`AsyncStorage`)**: Save long-tail tokens on-device, set target prices, and trigger haptic price alerts on the go.

---

## 🦎 How CoinGecko API Is Used

- **Live Token & Pool Audits (`lib/coingecko.ts`)**: Queries CoinGecko's Solana Onchain DEX API (`/networks/solana/tokens/{mint}` and `/networks/solana/tokens/{mint}/pools`) to compute a transparent **0–100 Shield Safety Score (Grade A–F)** across 5 quantitative factors:
  1. Pool Liquidity Depth (TVL)
  2. 24h Volume / TVL Turnover (wash-trading detection)
  3. 24h Price Volatility
  4. 24h Buy/Sell Orderflow Balance (honeypot/dump skew detection)
  5. FDV / Liquidity Backing Ratio
- **Long-Tail Solana Pool Radar**: Streams live **Trending Solana Pools**, **New Pool Launches**, and **Search** across Raydium, Orca, Meteora, and PumpSwap.
- **Live Wallet USD Valuation & Pocket Alerts**: Fetches live SOL/USD and watched token USD prices.
- **Zero API Keys in the APK**: No CoinGecko API key is ever bundled in the Android APK or committed to git. A deployable Cloudflare Worker proxy (`proxy/worker.js`) is included to attach a server-side `COINGECKO_API_KEY` secret safely with 30-second edge caching.

---

## ⚡ How Solana Mobile Is Used

- **Official Template Foundation**: Scaffolded directly with `npx solana-mobile@latest create tapguard-seeker -t expo-web3js-wallet`.
- **Mobile Wallet Adapter (MWA)**: Uses `@wallet-ui/react-native-web3js` + `@solana/web3.js` for:
  - Wallet authorization (`connect` / `disconnect`)
  - **Sign-In With Solana (SIWS)** (`signIn`) paired with server-side nonce issuance in `proxy/worker.js` for **Seeker Genesis Token (SGT)** verification architecture
  - **Cryptographic Shield Attestation Signing** (`signMessages`)
  - **Solana Pay SOL Execution** (`signAndSendTransactions` on Devnet or Mainnet-Beta)
- **Solana dApp Store Ready**: Includes `publishing/config.yaml` manifest ready for `npx solana-mobile release`.

---

## 🚀 Setup & Local Development

```bash
git clone https://github.com/91xingod/tapguard-seeker.git
cd tapguard-seeker
cp .env.example .env   # Optional: set EXPO_PUBLIC_COINGECKO_PROXY_URL (never put API keys here)
npm install
npx tsc --noEmit
npm run android:build  # Generates native Android project via Expo Prebuild
```

### Installing the Prebuilt APK on Android / Emulator
1. Download `tapguard-seeker-v1.0.0.apk` from [GitHub Releases](https://github.com/91xingod/tapguard-seeker/releases/tag/v1.0.0).
2. Install on your Seeker, Android phone, or emulator (`adb install tapguard-seeker-v1.0.0.apk`).
3. For emulators without a wallet, install the official [Solana Mobile Fake Wallet](https://github.com/solana-mobile/mobile-wallet-adapter) and tap **Connect MWA** in TapGuard.

---

## 🔒 Privacy & Security

- Zero hardcoded API keys or secrets anywhere in the repository or APK.
- Camera access is used strictly on-device for QR code scanning and never uploaded.
- All wallet signing happens exclusively inside the user's trusted MWA wallet (Seed Vault / Phantom / Solflare / Fake Wallet).
