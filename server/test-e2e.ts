import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createKugoApp } from './index.js';

async function run() {
  const app = createKugoApp();
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Health endpoint
    const health = await fetch(`${base}/api/health`).then((r) => r.json());
    assert.equal(health.ok, true);
    assert.equal(health.service, 'kugo-fiber-payments');
    assert.ok(health.activeChannels >= 3);
    console.log('  ✓ 1. GET /api/health verified');

    // 2. Directory & Nearby discovery
    const dir = await fetch(`${base}/api/directory?q=budi`).then((r) => r.json());
    assert.ok(dir.users.some((u: { handle: string }) => u.handle === 'budi'));
    const nearby = await fetch(`${base}/api/nearby?exclude=ibrahim`).then((r) => r.json());
    assert.ok(nearby.peers.length >= 3);
    console.log('  ✓ 2. GET /api/directory & /api/nearby verified');

    // 3. Register new universal @handle
    const reg = await fetch(`${base}/api/users/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        handle: 'kugo_tester',
        displayName: 'Kugo QA Tester',
        homeCurrency: 'NGN',
        city: 'Lagos',
      }),
    });
    assert.equal(reg.status, 201);
    const regBody = await reg.json();
    assert.equal(regBody.user.handle, 'kugo_tester');
    console.log('  ✓ 3. POST /api/users/register verified');

    // 4. Mint Fiber POS Invoice
    const invRes = await fetch(`${base}/api/invoices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipientHandle: 'kopi_senja',
        amountLocal: 120000,
        currency: 'IDR',
        asset: 'RUSD',
        memo: 'E2E Espresso Order',
      }),
    });
    assert.equal(invRes.status, 201);
    const invData = await invRes.json();
    assert.ok(invData.invoice.invoiceAddress.startsWith('fibt1'));
    console.log('  ✓ 4. POST /api/invoices (Fiber new_invoice) verified');

    // 5. Execute Borderless Fiber Payment (NGN -> IDR) & check balances + HTLC proof
    const payRes = await fetch(`${base}/api/payments/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromHandle: 'ibrahim',
        toHandle: 'kopi_senja',
        amountLocal: 15800,
        fromCurrency: 'NGN',
        toCurrency: 'IDR',
        asset: 'RUSD',
        memo: 'E2E Borderless Coffee',
        method: 'qr',
        invoiceAddress: invData.invoice.invoiceAddress,
      }),
    });
    assert.equal(payRes.status, 201);
    const payData = await payRes.json();
    assert.equal(payData.payment.status, 'Settled');
    assert.ok(payData.payment.latencyMs < 100);
    assert.ok(payData.payment.savingsUsd > 2);
    assert.equal(payData.payment.paymentHash, invData.invoice.paymentHash);
    console.log('  ✓ 5. POST /api/payments/send (Fiber HTLC settlement + invoice reconciliation) verified');

    // 6. Open a new Fiber payment channel
    const chRes = await fetch(`${base}/api/channels/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        peerName: 'BRI Venture Testnet Hub',
        corridorRegion: 'Jakarta ↔ Lagos',
        asset: 'RUSD',
        fundingUsd: 200,
      }),
    });
    assert.equal(chRes.status, 201);
    const chData = await chRes.json();
    assert.equal(chData.channel.state, 'CHANNEL_READY');
    console.log('  ✓ 6. POST /api/channels/open verified');

    // 7. Reject self-send cleanly with 400
    const badSelf = await fetch(`${base}/api/payments/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromHandle: 'ibrahim',
        toHandle: 'ibrahim',
        amountLocal: 1000,
        fromCurrency: 'NGN',
        asset: 'RUSD',
        method: 'handle',
      }),
    });
    assert.equal(badSelf.status, 400);
    console.log('  ✓ 7. Self-payment guard (400) verified');

    console.log('\nALL 7 KUGO E2E CHECKS PASSED!');
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error('E2E test failed:', err);
  process.exit(1);
});
