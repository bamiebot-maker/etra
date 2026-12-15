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
    assert.ok(health.activeChannels >= 2);
    console.log('  ✓ 1. GET /api/health verified');

    // 2. Directory & Nearby discovery (recipients exist, zero fake logged-in user)
    const dir = await fetch(`${base}/api/directory?q=budi`).then((r) => r.json());
    assert.ok(dir.users.some((u: { handle: string }) => u.handle === 'budi'));
    const nearby = await fetch(`${base}/api/nearby`).then((r) => r.json());
    assert.ok(nearby.peers.length >= 3);
    console.log('  ✓ 2. GET /api/directory & /api/nearby verified');

    // 3. Real Wallet Auth starts at $0.00 balance & 0 transactions (zero fake demo values!)
    const walletAddr = `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsq${Date.now().toString(16).padEnd(34, 'a')}`;
    const preLookup = await fetch(`${base}/api/auth/wallet/${encodeURIComponent(walletAddr)}`).then((r) => r.json());
    assert.equal(preLookup.exists, false);

    const uniqueHandle = `real_${Date.now().toString(36)}`;
    const badHandle = await fetch(`${base}/api/auth/wallet-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        walletAddress: walletAddr,
        walletProvider: 'CKB Testnet Address',
        handle: '!!!',
        displayName: 'Bad',
        homeCurrency: 'NGN',
      }),
    });
    assert.equal(badHandle.status, 400);

    const sessionRes = await fetch(`${base}/api/auth/wallet-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        walletAddress: walletAddr,
        walletProvider: 'CKB Testnet Address',
        handle: uniqueHandle,
        displayName: 'Real Builder',
        homeCurrency: 'NGN',
        city: 'Lagos',
      }),
    });
    assert.equal(sessionRes.status, 201);
    const sessionData = await sessionRes.json();
    assert.equal(sessionData.user.balanceUsd, 0, 'New wallet account MUST start at $0.00 (no fake demo balance)');
    assert.equal(sessionData.user.totalSavedUsd, 0);

    const meZero = await fetch(`${base}/api/me/${uniqueHandle}`).then((r) => r.json());
    assert.equal(meZero.payments.length, 0, 'New wallet account MUST start with 0 fake transactions');
    console.log('  ✓ 3. Real wallet auth starts at $0.00 & 0 transactions (zero fake data) verified');

    // 4. Sending with $0 balance is rejected cleanly with 400
    const noFunds = await fetch(`${base}/api/payments/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromHandle: uniqueHandle,
        toHandle: 'budi',
        amountLocal: 15800,
        fromCurrency: 'NGN',
        asset: 'RUSD',
        method: 'handle',
      }),
    });
    assert.equal(noFunds.status, 400);
    console.log('  ✓ 4. Unfunded $0 wallet send properly rejected (400)');

    // 5. Explicit Testnet Faucet deposit funds the wallet
    const faucetRes = await fetch(`${base}/api/users/${uniqueHandle}/faucet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amountUsd: 100 }),
    });
    assert.equal(faucetRes.status, 200);
    const faucetData = await faucetRes.json();
    assert.equal(faucetData.user.balanceUsd, 100);
    assert.equal(faucetData.user.ckbBalance, 2500);
    console.log('  ✓ 5. Explicit testnet faucet funding verified');

    // 6. Mint Fiber POS Invoice & retrieve via GET /api/invoices/:invoiceAddress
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
    const lookupRes = await fetch(`${base}/api/invoices/${encodeURIComponent(invData.invoice.invoiceAddress)}`);
    assert.equal(lookupRes.status, 200);
    console.log('  ✓ 6. POST /api/invoices & GET /api/invoices/:address verified');

    // 7. Execute real RUSD payment (NGN -> IDR) & verify HTLC proof
    const payRes = await fetch(`${base}/api/payments/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromHandle: uniqueHandle,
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
    assert.equal(payData.payment.paymentHash, invData.invoice.paymentHash);
    console.log('  ✓ 7. RUSD HTLC payment & invoice reconciliation verified');

    // 8. Execute CKB payment & verify RUSD stays untouched while CKB decrements
    const beforeCkb = await fetch(`${base}/api/me/${uniqueHandle}`).then((r) => r.json());
    const ckbPay = await fetch(`${base}/api/payments/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromHandle: uniqueHandle,
        toHandle: 'budi',
        amountLocal: 15800,
        fromCurrency: 'NGN',
        toCurrency: 'IDR',
        asset: 'CKB',
        memo: 'E2E CKB Native Transfer',
        method: 'handle',
      }),
    });
    assert.equal(ckbPay.status, 201);
    const afterCkb = await fetch(`${base}/api/me/${uniqueHandle}`).then((r) => r.json());
    assert.equal(afterCkb.user.balanceUsd, beforeCkb.user.balanceUsd);
    assert.ok(afterCkb.user.ckbBalance < beforeCkb.user.ckbBalance);
    console.log('  ✓ 8. CKB native balance accounting verified');

    // 9. Open & close Fiber payment channel
    const chRes = await fetch(`${base}/api/channels/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        peerName: 'Jakarta Fiber Hub',
        corridorRegion: 'Indonesia ↔ Nigeria',
        asset: 'RUSD',
        fundingUsd: 200,
      }),
    });
    assert.equal(chRes.status, 201);
    const chData = await chRes.json();
    const closeRes = await fetch(`${base}/api/channels/${encodeURIComponent(chData.channel.channelId)}/close`, {
      method: 'POST',
    });
    assert.equal(closeRes.status, 200);
    console.log('  ✓ 9. Fiber channel open & close verified');

    // 10. Reconnecting the same wallet logs straight back into existing account
    const reconnect = await fetch(`${base}/api/auth/wallet-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        walletAddress: walletAddr,
        walletProvider: 'CKB Testnet Address',
      }),
    });
    assert.equal(reconnect.status, 200);
    const recData = await reconnect.json();
    assert.equal(recData.isNew, false);
    assert.equal(recData.user.handle, uniqueHandle);
    console.log('  ✓ 10. Wallet reconnect restores existing account verified');

    console.log('\nALL 10 PRODUCTION KUGO E2E CHECKS PASSED!');
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error('E2E test failed:', err);
  process.exit(1);
});
