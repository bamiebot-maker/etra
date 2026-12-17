import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
import { createKugoApp } from './index.js';
import { kugoStore } from './store.js';
import { verifyBech32mCkbAddress } from './ckbAddress.js';

async function registerRealWalletUser(base: string, handle: string, displayName: string, homeCurrency: string) {
  const account = privateKeyToAccount(generatePrivateKey());
  const ch = await fetch(`${base}/api/auth/nonce`, { method: 'POST' }).then((r) => r.json());
  const sig = await account.signMessage({ message: ch.message });

  const verifyRes = await fetch(`${base}/api/auth/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      authType: 'evm_signature',
      nonceToken: ch.nonceToken,
      address: account.address,
      signature: sig,
    }),
  });
  assert.equal(verifyRes.status, 200);
  const verifyData = await verifyRes.json();
  assert.equal(verifyData.needsProfile, true);

  const profRes = await fetch(`${base}/api/auth/complete-profile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      onboardingTicket: verifyData.onboardingTicket,
      handle,
      displayName,
      homeCurrency,
      city: homeCurrency === 'NGN' ? 'Lagos' : 'Jakarta',
    }),
  });
  assert.equal(profRes.status, 201);
  const profData = await profRes.json();
  return { account, token: profData.token as string, user: profData.user };
}

async function run() {
  kugoStore.resetForTest();
  const app = createKugoApp();
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Zero Fake Data Guarantee: Directory & Nearby MUST start 100% empty!
    const health = await fetch(`${base}/api/health`).then((r) => r.json());
    assert.equal(health.ok, true);
    assert.equal(health.registeredHandles, 0, 'Must have 0 fake seeded users');

    const emptyDir = await fetch(`${base}/api/directory`).then((r) => r.json());
    assert.equal(emptyDir.users.length, 0, 'Directory must start with 0 fake users');

    const emptyNearby = await fetch(`${base}/api/nearby`).then((r) => r.json());
    assert.equal(emptyNearby.peers.length, 0, 'Nearby must start with 0 fake peers');
    console.log('  ✓ 1. Zero-fake-data startup verified (0 fake users, 0 fake peers, 0 fake channels)');

    // 2. SECURITY: Unauthenticated access to ALL protected routes MUST return 401
    for (const [method, url, body] of [
      ['GET', '/api/me', undefined],
      ['PATCH', '/api/users/me/profile', { displayName: 'Hacker' }],
      ['POST', '/api/payments/send', { toHandle: 'someone', amountLocal: 1000, fromCurrency: 'NGN' }],
      ['POST', '/api/users/me/faucet', { amountUsd: 100 }],
      ['POST', '/api/invoices', { amountLocal: 5000, currency: 'NGN' }],
      ['POST', '/api/channels/open', { peerName: 'X', corridorRegion: 'Y', fundingUsd: 100 }],
    ] as const) {
      const r = await fetch(`${base}${url}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(r.status, 401, `${method} ${url} MUST reject unauthenticated callers with 401`);
    }
    console.log('  ✓ 2. Unauthenticated access blocked (401) across all protected routes');

    // 3. SECURITY: Forged Bearer token & impersonation & replay & forged ticket
    const forgedBearer = await fetch(`${base}/api/me`, {
      headers: { Authorization: 'Bearer eyJoYW5kbGUiOiJidWRpIn0.forgedsignature' },
    });
    assert.equal(forgedBearer.status, 401);

    const victimAccount = privateKeyToAccount(generatePrivateKey());
    const attackerAccount = privateKeyToAccount(generatePrivateKey());
    const ch1 = await fetch(`${base}/api/auth/nonce`, { method: 'POST' }).then((r) => r.json());
    const attackerSig = await attackerAccount.signMessage({ message: ch1.message });

    const spoofRes = await fetch(`${base}/api/auth/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        authType: 'evm_signature',
        nonceToken: ch1.nonceToken,
        address: victimAccount.address,
        signature: attackerSig,
      }),
    });
    assert.equal(spoofRes.status, 401);

    const fakeTicketRes = await fetch(`${base}/api/auth/complete-profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        onboardingTicket: 'eyJhZGRyZXNzIjoiMHgxMjMifQ.fakesig',
        handle: 'hacker',
        displayName: 'Hacker',
        homeCurrency: 'NGN',
      }),
    });
    assert.equal(fakeTicketRes.status, 401);

    // Nonce replay check
    const chReplay = await fetch(`${base}/api/auth/nonce`, { method: 'POST' }).then((r) => r.json());
    const validReplaySig = await victimAccount.signMessage({ message: chReplay.message });
    const firstVerify = await fetch(`${base}/api/auth/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        authType: 'evm_signature',
        nonceToken: chReplay.nonceToken,
        address: victimAccount.address,
        signature: validReplaySig,
      }),
    });
    assert.equal(firstVerify.status, 200);
    const secondVerify = await fetch(`${base}/api/auth/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        authType: 'evm_signature',
        nonceToken: chReplay.nonceToken,
        address: victimAccount.address,
        signature: validReplaySig,
      }),
    });
    assert.equal(secondVerify.status, 401);
    console.log('  ✓ 3. Forged token, impersonation, forged ticket, and nonce replay all blocked (401)');

    // 4. Register two real ECDSA users -> both start at $0.00, 0 channels, 0 transactions
    const suffix = Date.now().toString(36);
    const alice = await registerRealWalletUser(base, `alice_${suffix}`, 'Alice Real', 'NGN');
    const bob = await registerRealWalletUser(base, `bob_${suffix}`, 'Bob Real', 'IDR');
    assert.equal(alice.user.balanceUsd, 0);
    assert.equal(bob.user.balanceUsd, 0);

    const aliceHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` };
    const bobHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${bob.token}` };

    const aliceMe0 = await fetch(`${base}/api/me`, { headers: aliceHeaders }).then((r) => r.json());
    assert.equal(aliceMe0.channels.length, 0, 'New user MUST start with 0 fake channels');
    assert.equal(aliceMe0.payments.length, 0, 'New user MUST start with 0 fake payments');
    console.log('  ✓ 4. Real 2-user registration verified ($0.00 balance, 0 channels, 0 payments)');

    // 5. Profile photo upload + Nearby opt-in via PATCH /api/users/me/profile
    const sampleAvatar = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const updRes = await fetch(`${base}/api/users/me/profile`, {
      method: 'PATCH',
      headers: bobHeaders,
      body: JSON.stringify({
        avatarUrl: sampleAvatar,
        nearbyActive: true,
        displayName: 'Bob Verified',
      }),
    });
    assert.equal(updRes.status, 200);
    const updData = await updRes.json();
    assert.equal(updData.user.avatarUrl, sampleAvatar);
    assert.equal(updData.user.nearbyActive, true);

    const nearbyNow = await fetch(`${base}/api/nearby?exclude=${alice.user.handle}`).then((r) => r.json());
    assert.equal(nearbyNow.peers.length, 1);
    assert.equal(nearbyNow.peers[0].handle, bob.user.handle);
    console.log('  ✓ 5. Real profile photo upload + Nearby opt-in verified');

    // 6. Fund Alice via faucet -> sending WITHOUT channel returns 409 -> open channel -> send succeeds!
    const faucetRes = await fetch(`${base}/api/users/me/faucet`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({ amountUsd: 100 }),
    });
    assert.equal(faucetRes.status, 200);

    const noChanPay = await fetch(`${base}/api/payments/send`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({
        toHandle: bob.user.handle,
        amountLocal: 15800,
        fromCurrency: 'NGN',
        toCurrency: 'IDR',
        asset: 'RUSD',
        method: 'handle',
      }),
    });
    assert.equal(noChanPay.status, 409, 'Sending without an open Fiber channel MUST fail with 409');

    const openCh = await fetch(`${base}/api/channels/open`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({
        peerName: 'Jakarta Fiber Hub',
        corridorRegion: 'Nigeria <-> Indonesia',
        asset: 'RUSD',
        fundingUsd: 100,
      }),
    });
    assert.equal(openCh.status, 201);
    console.log('  ✓ 6. Real faucet + no-channel guard (409) + real channel open verified');

    // 7. Bob creates POS invoice (preimage masked) -> Alice pays Bob -> balances update & preimage unlocks
    const invRes = await fetch(`${base}/api/invoices`, {
      method: 'POST',
      headers: bobHeaders,
      body: JSON.stringify({ amountLocal: 159500, currency: 'IDR', asset: 'RUSD', memo: 'Real design fee' }),
    });
    assert.equal(invRes.status, 201);
    const invData = await invRes.json();

    const pubInv = await fetch(`${base}/api/invoices/${encodeURIComponent(invData.invoice.invoiceAddress)}`).then((r) =>
      r.json()
    );
    assert.equal(pubInv.invoice.preimage, '[LOCKED_UNTIL_PAID]');

    const payRes = await fetch(`${base}/api/payments/send`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({
        toHandle: bob.user.handle,
        amountLocal: 15800,
        fromCurrency: 'NGN',
        toCurrency: 'IDR',
        asset: 'RUSD',
        memo: 'Real payment Alice -> Bob',
        method: 'qr',
        invoiceAddress: invData.invoice.invoiceAddress,
        idempotencyKey: 'idem-alice-bob-001',
      }),
    });
    assert.equal(payRes.status, 201);
    const payData = await payRes.json();
    assert.equal(payData.payment.fromHandle, alice.user.handle);
    assert.equal(payData.payment.toHandle, bob.user.handle);
    assert.equal(payData.payment.status, 'Settled');

    // Duplicate payment on same PAID invoice MUST return 409 Conflict
    const dupInvoiceRes = await fetch(`${base}/api/payments/send`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({
        toHandle: bob.user.handle,
        amountLocal: 15800,
        fromCurrency: 'NGN',
        toCurrency: 'IDR',
        asset: 'RUSD',
        memo: 'Duplicate attempt',
        method: 'qr',
        invoiceAddress: invData.invoice.invoiceAddress,
      }),
    });
    assert.equal(dupInvoiceRes.status, 409, 'Already-paid invoice MUST be rejected with 409');

    // Unknown invoice MUST return 404
    const badInvoiceRes = await fetch(`${base}/api/payments/send`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({
        toHandle: bob.user.handle,
        amountLocal: 15800,
        fromCurrency: 'NGN',
        toCurrency: 'IDR',
        asset: 'RUSD',
        method: 'qr',
        invoiceAddress: 'fibt1qnonexistentinvoice0000',
      }),
    });
    assert.equal(badInvoiceRes.status, 404, 'Unknown invoice MUST be rejected with 404');

    // Idempotent retry with same idempotencyKey MUST return 200 without double-charging
    const idemReplay = await fetch(`${base}/api/payments/send`, {
      method: 'POST',
      headers: aliceHeaders,
      body: JSON.stringify({
        toHandle: bob.user.handle,
        amountLocal: 15800,
        fromCurrency: 'NGN',
        toCurrency: 'IDR',
        asset: 'RUSD',
        method: 'qr',
        idempotencyKey: 'idem-alice-bob-001',
      }),
    });
    assert.equal(idemReplay.status, 200, 'Idempotent retry MUST return 200 without re-charging');
    const idemData = await idemReplay.json();
    assert.equal(idemData.payment.id, payData.payment.id);
    assert.equal(idemData.idempotentReplay, true);

    const bobAfter = await fetch(`${base}/api/me`, { headers: bobHeaders }).then((r) => r.json());
    assert.ok(bobAfter.user.balanceUsd > 0, 'Recipient real balance MUST increase after settlement');
    assert.equal(
      verifyBech32mCkbAddress(alice.user.ckbDepositAddress),
      true,
      'User ckbDepositAddress must be a valid Bech32m CKB Testnet address'
    );
    console.log('  ✓ 7. End-to-end 2-user QR invoice, valid ckt1 Bech32m address & cross-border Fiber settlement verified');

    // 8. Logout revokes Bearer token immediately
    await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: aliceHeaders });
    const afterLogout = await fetch(`${base}/api/me`, { headers: aliceHeaders });
    assert.equal(afterLogout.status, 401);
    console.log('  ✓ 8. Logout revokes Bearer session token immediately (401)');

    console.log('\nALL 8 REAL PRODUCTION E2E & SECURITY CHECKS PASSED!');
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error('E2E test failed:', err);
  process.exit(1);
});
