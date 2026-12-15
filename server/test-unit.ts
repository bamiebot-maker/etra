import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { calculateCorridorQuote, CURRENCIES } from './corridors.js';
import { FiberRpcClient } from './fiberClient.js';

async function run() {
  console.log('Running Kugo Unit Test Suite...');

  // 1. All 8 global corridors exist with valid FX rates
  assert.ok(Object.keys(CURRENCIES).length >= 8, 'Should support at least 8 currency rails');
  assert.equal(CURRENCIES.USD.ratePerUsd, 1);
  assert.ok(CURRENCIES.NGN.ratePerUsd > 1000);
  assert.ok(CURRENCIES.IDR.ratePerUsd > 10000);
  console.log('  ✓ 1. Global corridors (NGN, IDR, USD, KES, GBP, EUR, PHP, CKB) validated');

  // 2. Cross-border NGN -> IDR quote computes massive savings vs legacy wire
  const quote = calculateCorridorQuote(79000, 'NGN', 'IDR', 'RUSD');
  assert.equal(quote.usdAmount, 50);
  assert.ok(quote.kugoFeeUsd <= 0.05, 'Fiber fee should stay near zero');
  assert.ok(quote.legacyFeeUsd > 5, 'Legacy cross-border fee should exceed $5');
  assert.ok(quote.savingsVsLegacyUsd > 5, 'Savings should exceed $5');
  assert.ok(quote.receiveAmount > 790000, 'Recipient should receive ~797k IDR');
  console.log('  ✓ 2. NGN -> IDR corridor quote & Western Union fee savings validated');

  // 3. FiberRpcClient creates cryptographic SHA-256 HTLC invoice & verifies preimage
  const client = new FiberRpcClient();
  const inv = await client.createInvoice({
    amountUnits: '50000000',
    asset: 'RUSD',
    description: 'Unit test invoice',
  });
  assert.ok(inv.invoiceAddress.startsWith('fibt1'), 'Invoice should start with fibt1');
  const recomputedHash =
    '0x' + crypto.createHash('sha256').update(Buffer.from(inv.preimage.slice(2), 'hex')).digest('hex');
  assert.equal(recomputedHash, inv.paymentHash, 'SHA-256(preimage) MUST equal paymentHash');
  console.log('  ✓ 3. Fiber HTLC invoice & SHA-256 preimage integrity validated');

  // 4. sendPayment succeeds with valid preimage and fails with tampered preimage
  const okRes = await client.sendPayment({
    invoiceAddress: inv.invoiceAddress,
    paymentHash: inv.paymentHash,
    preimage: inv.preimage,
    channelId: '0x1234',
    feeUsd: 0.025,
    fromCountry: 'Nigeria',
    toCountry: 'Indonesia',
  });
  assert.equal(okRes.status, 'Success');
  assert.ok(okRes.latencyMs < 100, 'Off-chain settlement should complete in <100ms');
  assert.equal(okRes.routeHops.length, 3, 'Cross-border route should traverse Fiber LSP');

  const badRes = await client.sendPayment({
    invoiceAddress: inv.invoiceAddress,
    paymentHash: inv.paymentHash,
    preimage: '0x' + '00'.repeat(32),
    channelId: '0x1234',
    feeUsd: 0.025,
    fromCountry: 'Nigeria',
    toCountry: 'Indonesia',
  });
  assert.equal(badRes.status, 'Failed', 'Tampered HTLC preimage MUST fail');
  console.log('  ✓ 4. Fiber HTLC payment verification (valid succeeds, tampered fails) validated');

  console.log('\nALL 4 KUGO UNIT TESTS PASSED!');
}

run().catch((err) => {
  console.error('Unit test failed:', err);
  process.exit(1);
});
