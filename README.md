# etra — Borderless Instant Payments & Zero-FX Corridor on Nervos Fiber Network

> **Pay anyone in `<60ms` by `@handle`, QR code, or Nearby Tap — across Nigeria, Indonesia, Kenya, UK, Europe & beyond — without 7% Western Union fees or ugly wallet addresses.**

Built for **Show Me the Use Case: Nervos Fiber Network Product Hackathon (December 2026)**.

---

## 1. The Problem & Why Fiber Network Is Required

Local payment apps like **OPay/PalmPay (Nigeria)** and **QRIS/GoPay (Indonesia)** work great *inside* one country — but the moment a freelancer, student, traveler, or small business sends **$10–$250 across borders**, they hit a brick wall:
- **Western Union / Bank Wires:** 6.8%–8.5% fees + hidden FX spreads + 1–3 business days wait.
- **Layer-1 Crypto:** Ugly 64-character addresses, variable gas fees, and slow block confirmations.

**etra** solves both sides at once:
1. **Universal Consumer UX (TAPP Identity Layer):** Every user gets a country-agnostic `@handle`, a personal scannable QR code, and **Nearby Tap Discovery** (Web Bluetooth + Proximity Radar) — zero blockchain jargon.
2. **Nervos Fiber Network Settlement Rail:** Under the hood, Kugo routes **RGB++ stablecoins (`RUSD`)** and native **`CKB`** across off-chain Fiber payment channels (`open_channel` → `new_invoice` → `send_payment`) in **`<60ms`** for **`<$0.05`**, backed by Nervos CKB Layer-1 security.

---

## 2. Core Features Built

- **Universal `@handle` Identity & Multi-Currency Balance:** Switch personas or claim a brand-new `@handle` in 30 seconds across 8 currency rails (`NGN`, `IDR`, `USD`, `KES`, `GBP`, `EUR`, `PHP`, `CKB`).
- **Zero-FX Corridor Engine:** Real-time mid-market conversion preview with side-by-side **Kugo Fiber vs. Wise vs. Western Union** fee & speed comparisons + cumulative FX savings tracker.
- **Real Camera + Image QR Scanner & Merchant POS:** Scan any `kugo://pay/@handle` or `fibt1...` Fiber invoice with your phone camera, upload a QR PNG, or mint live Merchant POS invoices (`new_invoice`).
- **Nearby Tap Radar:** Animated proximity radar with **Web Bluetooth API** device discovery + live nearby peer/merchant cards.
- **Fiber Payment Channels Manager:** Inspect live outbound/inbound liquidity bars, open new `RUSD`/`CKB` channels (`open_channel`), or cooperatively settle/close to CKB L1 (`shutdown_channel`).
- **Cryptographic HTLC Proof Inspector:** Click any settled transaction to inspect its `channel_id`, `fibt1...` invoice, `SHA-256 payment_hash`, `32-byte preimage`, multi-hop Fiber route, and exact millisecond finality.
- **Installable Mobile-First PWA + Desktop Command Center:** Sleek responsive Dribbble/shadcn-inspired fintech UI with native bottom dock on mobile and Bento Command Center on desktop.

---

## 3. Technical Architecture & Transparency (Live FNN RPC vs. Hosted Engine)

Kugo implements a **dual-mode Nervos Fiber Network JSON-RPC 2.0 client** ([server/fiberClient.ts](./server/fiberClient.ts)):

| Mode | Trigger | How It Works |
| :--- | :--- | :--- |
| **Live Fiber Testnet (`live_fnn_rpc`)** | Set `FIBER_RPC_URL=http://127.0.0.1:8227` in `.env` | Calls a live `fnn` daemon over JSON-RPC 2.0 (`node_info`, `open_channel`, `new_invoice`, `send_payment`) on CKB Pudge Testnet. |
| **Hosted Fiber Engine (`hosted_fiber_engine`)** | Default on hosted Vercel demo when no local `fnn` node is reachable | Executes real cryptographic SHA-256 HTLC `preimage` → `payment_hash` verification, `fibt1...` invoice generation, and atomic channel liquidity updates so judges can test every flow instantly in the browser. |

Kugo always displays the active execution mode transparently in the UI sidebar and inside every payment's **Cryptographic Proof Drawer**.

---

## 4. Target Audience, Business Model & Go-To-Market

- **Primary Audience:** Cross-border freelancers, remote engineering teams, diaspora remitters, university students abroad, and tourist-facing cafes/merchants along the **Africa ↔ Southeast Asia ↔ UK/EU** corridors.
- **Revenue Model:**
  - `0.05%` Fiber routing micro-fee (capped at `$0.05` on P2P sends).
  - `0.35%` instant local-rail off-ramp partner spread (NGN NIP / IDR QRIS / KES M-Pesa liquidity providers).
  - `$19/mo` Kugo Merchant POS Pro (multi-branch settlement & accounting export).
- **Go-To-Market:**
  1. **Phase 1 (Campus & Freelancer Wedge):** Partner with African & Indonesian dev communities, design collectives, and remote agencies tired of losing 7% on cross-border invoices.
  2. **Phase 2 (Merchant QR & Nearby Tap):** Onboard coworking hubs and specialty cafes in Lagos, Jakarta, and Nairobi with zero-MDR Fiber QR POS.
  3. **Phase 3 (Regional LSP Network):** Open liquidity channels with regulated regional payment partners for 1-tap local bank cash-out.

---

## 5. Run Locally

```bash
npm install
npm run dev
```

- Frontend PWA: `http://localhost:5175`
- Backend API & Fiber RPC Bridge: `http://localhost:4200`

### Run Automated Tests
```bash
npm run build
npm test
```

### Connect a Live Local Fiber Node (`fnn`)
Create `.env` from `.env.example`:
```env
FIBER_RPC_URL=http://127.0.0.1:8227
FIBER_NETWORK=testnet
```
Restart `npm run dev` — Kugo automatically switches its status badge to **`Live FNN RPC`**.
