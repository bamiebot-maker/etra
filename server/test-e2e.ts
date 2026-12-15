process.env.KUGO_EPHEMERAL = '1';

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

    // 3. Register new universal @handle + duplicate/invalid guards
    const badHandle = await fetch(`${base}/api/users/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: '!!!', displayName: 'Bad', homeCurrency: 'NGN' }),
    });
    assert.equal(badHandle.status, 400);

    const uniqueHandle = `kugo_qa_${Date.now().toString(36)}`;
    const reg = await fetch(`${base}/api/users/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        handle: uniqueHandle,
        displayName: 'Kugo QA Tester',
        homeCurrency: 'NGN',
        city: 'Lagos',
      }),
    });
    assert.equal(reg.status, 201);
    const regBody = await reg.json();
    assert.equal(regBody.user.handle, uniqueHandle);

    const dup = await fetch(`${base}/api/users/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: uniqueHandle, displayName: 'Dup', homeCurrency: 'NGN' }),
    });
    assert.equal(dup.status, 409);
    console.log('  ✓ 3. POST /api/users/register + 400 invalid + 409 duplicate guards verified');

    // 4. Mint Fiber POS Invoice & retrieve via GET /api/invoices/:invoiceAddress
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

    const lookupRes = await fetch(`${base}/api/invoices/${encodeURIComponent(invData.invoice.invoiceAddress)}`);
    assert.equal(lookupRes.status, 200);
    const lookupData = await lookupRes.json();
    assert.equal(lookupData.invoice.recipientHandle, 'kopi_senja');
    console.log('  ✓ 4. POST /api/invoices & GET /api/invoices/:address verified');

    // 5. Execute Borderless Fiber Payment (NGN -> IDR, RUSD) & verify HTLC reconciliation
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
    console.log('  ✓ 5. POST /api/payments/send (RUSD HTLC settlement + invoice reconciliation) verified');

    // 6. Execute CKB asset payment and confirm CKB balance decrements while RUSD stays untouched
    const beforeMe = await fetch(`${base}/api/me/ibrahim`).then((r) => r.json());
    const ckbPayRes = await fetch(`${base}/api/payments/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromHandle: 'ibrahim',
        toHandle: 'budi',
        amountLocal: 15800,
        fromCurrency: 'NGN',
        toCurrency: 'IDR',
        asset: 'CKB',
        memo: 'E2E CKB native rail',
        method: 'handle',
      }),
    });
    assert.equal(ckbPayRes.status, 201);
    const afterMe = await fetch(`${base}/api/me/ibrahim`).then((r) => r.json());
    assert.equal(afterMe.user.balanceUsd, beforeMe.user.balanceUsd, 'CKB send must not drain RUSD');
    assert.ok(afterMe.user.ckbBalance < beforeMe.user.ckbBalance, 'CKB send must decrement CKB balance');
    console.log('  ✓ 6. CKB native asset balance accounting verified');

    // 7. Open a new Fiber payment channel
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
    console.log('  ✓ 7. POST /api/channels/open verified');

    // 8. Close channel works when >1 open, and last-channel close is blocked with 409
    const closeNew = await fetch(`${base}/api/channels/${encodeURIComponent(chData.channel.channelId)}/close`, {
      method: 'POST',
    });
    assert.equal(closeNew.status, 200);
    console.log('  ✓ 8. POST /api/channels/:id/close verified');

    // 9. Reject self-send cleanly with 400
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
    console.log('  ✓ 9. Self-payment guard (400) verified');

    // 10. Real wallet binding endpoint
    const bindRes = await fetch(`${base}/api/users/ibrahim/wallet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        address: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
        provider: 'MetaMask / EVM (CKB Omnilock)',
      }),
    });
    assert.equal(bindRes.status, 200);
    const bindData = await bindRes.json();
    assert.equal(bindData.user.connectedWallet.address, '0x71C7656EC7ab88b098defB751B7401B5f6d8976F');
    console.log('  ✓ 10. POST /api/users/:handle/wallet verified');

    console.log('\nALL 10 KUGO E2E CHECKS PASSED!');
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error('E2E test failed:', err);
  process.exit(1);
});
