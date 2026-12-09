# AgroChain – Farm to Market Crop Traceability

A mobile app demonstrating immutable crop traceability from farm to final buyer, secured on the **Ethereum Sepolia** testnet.

> **Security note**: The QR code only *identifies* a crop batch. The smart contract holds the authoritative, tamper-evident records. No private keys are stored in the app or repo.

---

## Architecture

```
AgroChain/
├── blockchain/         Hardhat + Solidity (contract, tests, deploy, seed)
│   ├── contracts/AgroChain.sol
│   ├── scripts/deploy.ts
│   ├── scripts/seed.ts
│   └── test/AgroChain.test.ts
└── mobile/             React Native + Expo (Expo Router, TypeScript)
    ├── app/            index.tsx  crops.tsx  crop/[id].tsx  scanner.tsx  test-qr.tsx
    ├── components/     CropCard  JourneyTimeline  CropQRCode
    ├── services/       contract.ts  wallet.ts  qr.ts
    └── data/           mockCrops.json
```

---

## Quick Start

### Prerequisites

| Tool | Version |
|------|---------|
| Node | 18 + |
| npm  | 9 +  |
| Expo CLI | `npm i -g expo-cli` |
| Hardhat | installed via `npm install` |
| MetaMask Mobile | Latest (for wallet writes) |

---

## Blockchain Setup

### 1. Install dependencies

```bash
cd blockchain
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Fill in:
#   DEPLOYER_PRIVATE_KEY  – test wallet (Sepolia only, NEVER real funds)
#   SEPOLIA_RPC_URL       – Alchemy / Infura Sepolia endpoint
#   ETHERSCAN_API_KEY     – optional, for source verification
```

Get Sepolia ETH from:
- https://sepoliafaucet.com
- https://faucet.sepolia.dev

### 3. Run tests (local Hardhat network, no ETH needed)

```bash
npm test
# Expected: 20+ tests passing, 0 failing
```

### 4. Deploy to Sepolia

```bash
npm run deploy
# Outputs: contract address, Etherscan links
# Saves:   blockchain/deployed.json
```

### 5. Seed demo batches

```bash
npm run seed
# Registers AG001, AG002, AG003 and adds 4 journey events each
# NOTE: Farmer names are illustrative. The seeding wallet is the on-chain sender.
# Outputs: Etherscan links for every transaction
```

---

## Mobile App Setup

### 1. Install dependencies

```bash
cd mobile
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Fill in:
#   EXPO_PUBLIC_CONTRACT_ADDRESS       – from blockchain/deployed.json
#   EXPO_PUBLIC_SEPOLIA_RPC_URL        – public Sepolia RPC (https://rpc.sepolia.org)
#   EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID – free at https://cloud.walletconnect.com
```

### 3. Start the app

#### Expo Go (read-only features, no wallet writes)

```bash
cd mobile
npx expo start
# Scan the QR with Expo Go on your phone
```

#### Development Build (full features including WalletConnect writes)

```bash
# Install EAS CLI
npm install -g eas-cli

# Build development client (Android)
eas build --platform android --profile development

# Then start with dev client
npx expo start --dev-client
```

### 4. Run on simulators

```bash
# iOS Simulator
npx expo start --ios

# Android Emulator
npx expo start --android
```

---

## Deployed Contract (Phase 1 – Sepolia)

> **Update this section after running `npm run deploy` and `npm run seed`.**

| | |
|---|---|
| Contract Address | `0x...` (from `blockchain/deployed.json`) |
| Network | Ethereum Sepolia (chainId: 11155111) |
| Etherscan | `https://sepolia.etherscan.io/address/0x...` |

### Seed Transactions

| Batch | Action | Etherscan |
|-------|--------|-----------|
| AG001 Tomatoes | Register | `https://sepolia.etherscan.io/tx/0x...` |
| AG001 | Harvested event | `https://sepolia.etherscan.io/tx/0x...` |
| AG001 | Warehouse event | `https://sepolia.etherscan.io/tx/0x...` |
| AG001 | InTransit event | `https://sepolia.etherscan.io/tx/0x...` |
| AG001 | Delivered event | `https://sepolia.etherscan.io/tx/0x...` |
| AG002 Rice | Register | `https://sepolia.etherscan.io/tx/0x...` |
| *(…same for AG002, AG003)* | | |

---

## App Screens

| Screen | Route | Description |
|--------|-------|-------------|
| Home | `/` | Logo, wallet connection, network status, navigation |
| Crop Batches | `/crops` | AG001/002/003 cards with on-chain data |
| Crop Detail & Journey | `/crop/[id]` | Full on-chain history, timeline, tx links |
| QR Scanner | `/scanner` | Camera scan → on-chain lookup |
| Test a Crop QR | `/test-qr` | Demo mode, same code path, no camera |

---

## Phase 1 Testing Checklist

### Blockchain
- [ ] `npm test` – all tests pass on local Hardhat network
- [ ] Contract deployed to Sepolia
- [ ] AG001, AG002, AG003 registered and 4 events each visible on Etherscan
- [ ] Duplicate batchId registration reverts
- [ ] Unauthorised address cannot add events
- [ ] `getBatch("AG999")` returns `exists: false`
- [ ] `getJourneyEvents("AG999")` returns empty array

### Mobile App
- [ ] Home screen loads; network status shows Sepolia active
- [ ] Crop Batches screen fetches real on-chain data
- [ ] Crop Detail shows correct on-chain harvest date, stage, farmer name
- [ ] Journey timeline shows all events with timestamps and locations
- [ ] Sepolia explorer links open correctly in browser
- [ ] Generate QR button opens QR modal
- [ ] Add Journey Event with wallet → pending → confirmed → timeline refreshes
- [ ] Rejected tx shows "Wallet Rejected" message (cancel in MetaMask)
- [ ] Test a Crop QR → select Rice → Crop Detail loads AG002 on-chain data
- [ ] Network error / RPC failure shows error state (disable wifi and try)

---

## Security

- ✅ No private key in mobile app or repo
- ✅ `.env` is gitignored in both workspaces
- ✅ Every write requires explicit wallet approval
- ✅ App waits for on-chain confirmation before updating UI
- ✅ Pending / failed / rejected tx states all handled
- ✅ Farmer names are illustrative   data
- ✅ No photos, private info, or full certificates stored on-chain
- ✅ Records are append-only; no edit/delete functions exist in the contract

---

## Demo Batches

| Batch | Crop | Origin | Farmer (mock) |
|-------|------|--------|---------------|
| AG001 | Tomatoes | Nashik, Maharashtra | Ramesh Patil |
| AG002 | Rice | Thanjavur, Tamil Nadu | Suresh Kumar |
| AG003 | Mangoes | Ratnagiri, Maharashtra | Priya Desai |

> Farmer names are illustrative only and are not cryptographic proof of real identity. The seeding wallet is the on-chain transaction sender.

---

## Phase 2 (QR Generation & Verification)

Phase 2 is complete in this repo. The QR workflow:

1. **Generate QR** on Crop Detail → `buildQrPayload(batchId)` → `react-native-qrcode-svg`
2. **Save or share** the QR image (gallery / share sheet)
3. **Scan QR** on Scanner screen → `parseQrPayload(raw)` → `fetchBatch(batchId)` → Crop Detail
4. **Test QR** demo mode uses the same code path without camera

### Final Demo Script

1. Open AgroChain → view three crop batches
2. Open Tomatoes (AG001) → view on-chain journey
3. Generate QR → save or share
4. Scan it with the in-app scanner → verify Sepolia data loads
5. Open Test a Crop QR → select Rice (AG002) → open a tx in Etherscan
6. Scan or enter `AG999` → see "Invalid or unknown batch" error

---

## License

MIT · Test network only · No real funds used
