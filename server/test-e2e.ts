process.env.KUGO_EPHEMERAL = '1';

import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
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
    console.log('  ✓ 1. GET /api/health verified');

    // 2. SECURITY: Unauthenticated access to ALL protected routes MUST return 401
    for (const [method, url, body] of [
      ['GET', '/api/me', undefined],
      ['POST', '/api/payments/send', { toHandle: 'budi', amountLocal: 1000, fromCurrency: 'NGN' }],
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

    // 3. SECURITY: Forged Bearer token MUST return 401
    const forgedBearer = await fetch(`${base}/api/me`, {
      headers: { Authorization: 'Bearer eyJoYW5kbGUiOiJidWRpIn0.forgedsignature' },
    });
    assert.equal(forgedBearer.status, 401);
    console.log('  ✓ 3. Forged Bearer token blocked (401)');

    // 4. SECURITY: Impersonation attack (Attacker signs challenge, claims Victim address) MUST return 401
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
        address: victimAccount.address, // claiming victim's address!
        signature: attackerSig, // signed by attacker!
      }),
    });
    assert.equal(spoofRes.status, 401, 'Address impersonation MUST fail ecrecover with 401');
    console.log('  ✓ 4. Wallet impersonation attack blocked by real secp256k1 ecrecover (401)');

    // 5. SECURITY: Forged onboardingTicket MUST return 401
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
    console.log('  ✓ 5. Forged onboarding ticket blocked (401)');

    // 6. REAL CRYPTOGRAPHIC LOGIN: Victim signs real server nonce -> verified -> completes profile
    const ch2 = await fetch(`${base}/api/auth/nonce`, { method: 'POST' }).then((r) => r.json());
    const validSig = await victimAccount.signMessage({ message: ch2.message });

    const verifyRes = await fetch(`${base}/api/auth/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        authType: 'evm_signature',
        nonceToken: ch2.nonceToken,
        address: victimAccount.address,
        signature: validSig,
      }),
    });
    assert.equal(verifyRes.status, 200);
    const verifyData = await verifyRes.json();
    assert.equal(verifyData.needsProfile, true);
    assert.ok(verifyData.onboardingTicket);

    // 7. SECURITY: Replay attack (reusing the exact same valid signature + nonceToken) MUST return 401!
    const replayRes = await fetch(`${base}/api/auth/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        authType: 'evm_signature',
        nonceToken: ch2.nonceToken,
        address: victimAccount.address,
        signature: validSig,
      }),
    });
    assert.equal(replayRes.status, 401, 'Nonce replay attack MUST be rejected with 401');
    console.log('  ✓ 6 & 7. Real ECDSA login verified + single-use nonce replay attack blocked (401)');

    // 8. Complete profile -> starts at $0.00 & 0 transfers + receives signed Bearer token
    const uniqueHandle = `sec_${Date.now().toString(36)}`;
    const profRes = await fetch(`${base}/api/auth/complete-profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        onboardingTicket: verifyData.onboardingTicket,
        handle: uniqueHandle,
        displayName: 'Verified Builder',
        homeCurrency: 'NGN',
        city: 'Lagos',
      }),
    });
    assert.equal(profRes.status, 201);
    const profData = await profRes.json();
    const token = profData.token as string;
    assert.ok(token && token.includes('.'));
    assert.equal(profData.user.balanceUsd, 0);

    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    // 9. Fund via authenticated faucet -> mint invoice (preimage hidden publicly!) -> send RUSD & CKB
    const faucetRes = await fetch(`${base}/api/users/me/faucet`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ amountUsd: 100 }),
    });
    assert.equal(faucetRes.status, 200);

    const invRes = await fetch(`${base}/api/invoices`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ amountLocal: 15800, currency: 'NGN', asset: 'RUSD', memo: 'POS test' }),
    });
    assert.equal(invRes.status, 201);
    const invData = await invRes.json();
    const pubInv = await fetch(`${base}/api/invoices/${encodeURIComponent(invData.invoice.invoiceAddress)}`).then((r) =>
      r.json()
    );
    assert.equal(pubInv.invoice.preimage, '[LOCKED_UNTIL_PAID]', 'Unpaid invoice MUST NOT leak HTLC preimage');

    const payRes = await fetch(`${base}/api/payments/send`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        toHandle: 'budi',
        amountLocal: 15800,
        fromCurrency: 'NGN',
        toCurrency: 'IDR',
        asset: 'RUSD',
        memo: 'Verified transfer',
        method: 'handle',
      }),
    });
    assert.equal(payRes.status, 201);
    const payData = await payRes.json();
    assert.equal(payData.payment.fromHandle, uniqueHandle);
    assert.equal(payData.payment.status, 'Settled');
    console.log('  ✓ 8 & 9. Authenticated profile, invoice preimage hiding, and Fiber send verified');

    // 10. SECURITY: Logout revokes session token immediately!
    await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: authHeaders });
    const afterLogout = await fetch(`${base}/api/me`, { headers: authHeaders });
    assert.equal(afterLogout.status, 401, 'Revoked session token MUST fail with 401 after logout');
    console.log('  ✓ 10. Logout immediately revokes Bearer session token (401)');

    console.log('\nALL 10 SECURITY & PRODUCTION E2E TESTS PASSED!');
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error('E2E security test failed:', err);
  process.exit(1);
});
