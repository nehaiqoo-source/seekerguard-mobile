# Blip — Pocket Solana QR Scanner, Exit-Trap Simulator & Rug Radar

**Native Android & Solana Seeker app: scan any Solana Pay QR before you buy, simulate AMM whale-dump exit traps, track live Solana DEX volume dominance, and receive native rug-pull push alerts.**

Built for **Long Tail: a CoinGecko API Hackathon on Solana (Seeker Mobile Apps Track)**.

> **Installable Android APK:** Download directly from [GitHub Release v1.0.0](https://github.com/nehaiqoo-source/seekerguard-mobile/releases/tag/v1.0.0) (`SeekerGuard-v1.0.0-release.apk`).
>
> Data powered by [CoinGecko API](https://www.coingecko.com/en/api).

---

## What It Does (Built Specifically for Mobile & Seeker)

1. **Camera QR "Scan Before You Buy" (`Scan` tab):**
   - Point your Seeker camera at any **Solana Pay QR**, token mint QR, or paste a mint address/URL.
   - Fires tactile **haptic feedback** (green safe tap / amber warning / red danger buzz) and displays a 0–100 **Risk Score** (`SAFE` / `CAUTION` / `DANGER`) before you sign anything.
   - Detects **fake impersonator tokens** (e.g., fake `USDC`, `SOL`, `JUP`, `BONK`, `SKR`), low/thin pool liquidity, high top-10 whale concentration, active liquidity removals, low CoinGecko GT Score, ungraduated launchpad bonding curves, and heavy sell-pressure dumps.
   - **On-Chain MWA Attestation:** When a token passes safety checks, sign and record an immutable on-chain Memo receipt (`SeekerGuard:SAFE:<mint>:score=<n>`) via Mobile Wallet Adapter. High-risk `DANGER` tokens are blocked from safe attestation.
2. **Native Android Rug-Pull Push Alerts & New Pools Radar (`Radar` tab):**
   - Watch any Solana token and receive **native Android push notifications** when 24h price plunges ≥15% or liquidity drops below $5,000.
   - Browse live newly launched Solana DEX pools and tap any pool to run a full security audit.
3. **Connected Seeker Wallet Hygiene Scanner (`Wallet` tab):**
   - Connects via **Mobile Wallet Adapter (MWA)** (`@wallet-ui/react-native-kit` + `@solana/kit`).
   - Resolves `.skr` domains (`@solana-mobile/skr-domain`) and checks **Seeker Genesis Token** ownership (`@solana-mobile/skr-genesis-token`).
   - Audits your connected wallet's SPL token holdings via CoinGecko Analyst Wallet API to flag **suspicious unpriced scam airdrops** and **micro-dust phishing tokens**.
4. **Zero API Keys in APK:**
   - All CoinGecko API calls run through the included Node/Express proxy (`server/`). No API keys are ever bundled into the Android APK.

---

## How Coingecko API is used

All CoinGecko API requests are proxied through `server/src/index.js` using the Analyst/Pro API (`https://pro-api.coingecko.com/api/v3` with `x-cg-pro-api-key`, plus graceful fallback to public GeckoTerminal endpoints when running without a key):

- **Token Security & Trust Score:** `GET /onchain/networks/solana/tokens/{address}/info` (GT Score, GT Score breakdown, holder distribution, launchpad graduation details, CoinGecko verified ID, NSFW flag).
- **Live Pricing & Liquidity Depth:** `GET /onchain/networks/solana/tokens/{address}?include=top_pools&include_composition=true` (price USD, FDV, market cap, total reserve liquidity, 24h volume, top DEX pool).
- **Whale / Insider Concentration (Analyst+):** `GET /onchain/networks/solana/tokens/{address}/top_holders?holders=20`.
- **Active Rug-Pull Liquidity Removals (Analyst+):** `GET /onchain/networks/solana/pools/{pool_address}/liquidity_events` (PumpSwap & Meteora DAMM v2 remove-liquidity tracking).
- **Dump Pressure Analysis (Analyst+):** `GET /onchain/networks/solana/tokens/{address}/trades`.
- **Wallet Scam & Dust Token Hygiene (Analyst+):** `GET /onchain/wallets/{address}/balances?networks=solana`.
- **Watchlist Push Alerts:** `GET /onchain/simple/networks/solana/token_price/{addresses}?include_24hr_price_change=true&include_total_reserve_in_usd=true`.
- **Live New Pools Radar:** `GET /onchain/networks/solana/new_pools`.

---

## How Solana Mobile is used

- **Official Template:** Scaffolded natively with `npx solana-mobile@latest create seekerguard-mobile --template expo-kit-wallet`.
- **Mobile Wallet Adapter (MWA) & `@solana/kit`:** Full native Android wallet connection, Sign-In with Solana (SIWS), balance/activity lookup, and on-chain Memo attestation signing via `@wallet-ui/react-native-kit` and `@solana-program/memo`.
- **Seeker-Native Features:**
  - `.skr` primary domain resolution (`@solana-mobile/skr-domain`).
  - Seeker Genesis Token detection (`@solana-mobile/skr-genesis-token`).
  - Native phone hardware: Camera QR scanning (`expo-camera`), haptic danger alerts (`expo-haptics`), and native Android push notifications (`expo-notifications`).

---

## Setup & Run Locally

### 1. Start the CoinGecko Security Proxy (Required — keeps API key off the APK)

```bash
cd server
cp .env.example .env
# Edit server/.env and add your COINGECKO_API_KEY
npm install
npm start
```

The proxy runs on `http://0.0.0.0:8787`. Verify with:
```bash
curl http://localhost:8787/health
```

### 2. Run the Native Android App

> Note: MWA requires a native Android development build (Expo Go is not supported).

```bash
# From repo root
cp .env.example .env
npm install

# Start Android emulator (or connect Seeker via USB) and install Fake Wallet for testing
npx solana-mobile@latest device install fakewallet

# Build & run native Android app
npm run android
```

If testing on a physical USB Android / Seeker device against a local proxy:
```bash
adb reverse tcp:8787 tcp:8787
```
Then open **Settings → SeekerGuard API Proxy** in the app and set `http://localhost:8787` (or your deployed proxy URL).

### 3. Build an Installable Android APK

```bash
npm run android:build
cd android && ./gradlew assembleRelease
# Output APK: android/app/build/outputs/apk/release/app-release.apk
```

---

## Attribution

Market, pool, holder, liquidity-event, and wallet balance data is powered by the **CoinGecko API** (`https://www.coingecko.com/en/api`).
