import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import { CURRENCIES, calculateCorridorQuote, refreshLiveFxRates, type CurrencyCode } from './corridors.js';
import { fetchRealCkbTestnetBalance, getCkbChainStatus } from './ckbRpc.js';
import { fiberClient } from './fiberClient.js';
import { kugoStore, type KugoInvoice, type KugoPayment } from './store.js';

const envPath = path.join(process.cwd(), '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envPath);
  } catch {
    // ignore malformed local .env
  }
}

const currencyEnum = z.enum(['USD', 'NGN', 'IDR', 'KES', 'GBP', 'EUR', 'PHP', 'CKB']);

const walletSessionSchema = z.object({
  walletAddress: z.string().min(10).max(160),
  walletProvider: z.string().min(2).max(80),
  chainLabel: z.string().max(80).optional(),
  handle: z.string().min(2).max(24).optional(),
  displayName: z.string().min(2).max(48).optional(),
  homeCurrency: currencyEnum.optional(),
  city: z.string().max(40).optional(),
  role: z.enum(['personal', 'merchant']).optional(),
});

const invoiceSchema = z.object({
  recipientHandle: z.string().min(2),
  amountLocal: z.number().positive(),
  currency: currencyEnum,
  asset: z.enum(['RUSD', 'CKB']).default('RUSD'),
  memo: z.string().max(120).optional().default(''),
});

const sendPaymentSchema = z.object({
  fromHandle: z.string().min(2),
  toHandle: z.string().min(2),
  amountLocal: z.number().positive(),
  fromCurrency: currencyEnum,
  toCurrency: currencyEnum.optional(),
  asset: z.enum(['RUSD', 'CKB']).default('RUSD'),
  memo: z.string().max(120).optional().default(''),
  method: z.enum(['handle', 'qr', 'nearby']).default('handle'),
  invoiceAddress: z.string().optional(),
});

const openChannelSchema = z.object({
  peerName: z.string().min(2).max(60),
  corridorRegion: z.string().min(2).max(60),
  asset: z.enum(['RUSD', 'CKB']).default('RUSD'),
  fundingUsd: z.number().min(10).max(50000),
});

export function createKugoApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    const [node, ckb] = await Promise.all([
      fiberClient.getNodeStatus(kugoStore.channels),
      getCkbChainStatus(),
    ]);
    res.json({
      ok: true,
      service: 'kugo-fiber-payments',
      ...node,
      ckbTipBlock: ckb.tipBlockNumber,
      ckbRpcConnected: ckb.connected,
      corridorsSupported: Object.keys(CURRENCIES).length,
      registeredHandles: kugoStore.users.size,
    });
  });

  app.get('/api/corridors', async (_req, res) => {
    const fx = await refreshLiveFxRates();
    res.json({
      currencies: Object.values(CURRENCIES),
      fxSource: fx.source,
      fxUpdatedAt: fx.updatedAt,
    });
  });

  app.get('/api/quote', async (req, res) => {
    await refreshLiveFxRates();
    const amount = Number(req.query.amount ?? 25);
    const from = String(req.query.from ?? 'NGN').toUpperCase() as CurrencyCode;
    const to = String(req.query.to ?? 'IDR').toUpperCase() as CurrencyCode;
    const asset = req.query.asset === 'CKB' ? 'CKB' : 'RUSD';

    if (!CURRENCIES[from] || !CURRENCIES[to]) {
      res.status(400).json({ error: 'Unsupported currency code' });
      return;
    }
    const quote = calculateCorridorQuote(amount, from, to, asset);
    res.json({ quote });
  });

  app.get('/api/directory', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const exclude = typeof req.query.exclude === 'string' ? req.query.exclude : '';
    res.json({
      users: kugoStore.listDirectory(q, exclude),
    });
  });

  app.get('/api/nearby', (req, res) => {
    const exclude = typeof req.query.exclude === 'string' ? req.query.exclude : '';
    res.json({
      peers: kugoStore.listNearby(exclude),
      protocol: 'Web Bluetooth + Kugo Proximity Beacon',
    });
  });

  // Lookup existing wallet session (returns { exists: false } if wallet hasn't created a Kugo @handle yet)
  app.get('/api/auth/wallet/:address', (req, res) => {
    const user = kugoStore.findUserByWalletAddress(req.params.address);
    if (!user) {
      res.json({ exists: false, user: null });
      return;
    }
    res.json({ exists: true, user });
  });

  // Real Wallet Session Login / Registration — Zero fake balances!
  app.post('/api/auth/wallet-session', async (req, res) => {
    const parsed = walletSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid wallet address and details are required.', issues: parsed.error.issues });
      return;
    }

    const existingByWallet = kugoStore.findUserByWalletAddress(parsed.data.walletAddress);
    if (existingByWallet) {
      res.json({ user: existingByWallet, isNew: false });
      return;
    }

    if (!parsed.data.handle || !parsed.data.displayName || !parsed.data.homeCurrency) {
      res.status(400).json({ error: 'Please pick a @handle, display name, and home currency to finish setup.' });
      return;
    }

    const cleanHandle = kugoStore.normalizeHandle(parsed.data.handle);
    if (cleanHandle.length < 2) {
      res.status(400).json({ error: 'Handle must have at least 2 letters or numbers.' });
      return;
    }
    if (kugoStore.hasUser(cleanHandle)) {
      res.status(409).json({ error: `@${cleanHandle} is already taken. Try another handle.` });
      return;
    }

    const meta = CURRENCIES[parsed.data.homeCurrency];
    const onChain = await fetchRealCkbTestnetBalance(parsed.data.walletAddress);

    const user = kugoStore.registerWalletUser({
      handle: cleanHandle,
      displayName: parsed.data.displayName,
      homeCurrency: parsed.data.homeCurrency,
      country: meta.country,
      city: parsed.data.city || meta.country,
      flag: meta.flag,
      role: parsed.data.role,
      walletAddress: parsed.data.walletAddress,
      walletProvider: parsed.data.walletProvider,
      chainLabel: parsed.data.chainLabel,
      initialCkbBalance: onChain.ckbBalance,
      verifiedOnChain: onChain.verifiedOnChain,
    });

    res.status(201).json({ user, isNew: true });
  });

  // Sync live on-chain CKB Pudge Testnet balance for connected ckt1... address
  app.post('/api/users/:handle/sync-chain', async (req, res) => {
    const user = kugoStore.getUser(req.params.handle);
    if (!user) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const addr = user.connectedWallet?.address || '';
    const onChain = await fetchRealCkbTestnetBalance(addr);
    if (onChain.verifiedOnChain) {
      user.ckbBalance = onChain.ckbBalance;
      if (user.connectedWallet) user.connectedWallet.verifiedOnChain = true;
      kugoStore.saveSnapshot();
    }
    res.json({ user, onChain });
  });

  // Explicit Testnet Faucet Deposit (user explicitly requests test RUSD/CKB to test Fiber sends)
  app.post('/api/users/:handle/faucet', (req, res) => {
    const user = kugoStore.getUser(req.params.handle);
    if (!user) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const amountUsd = Math.min(500, Math.max(10, Number(req.body?.amountUsd || 100)));
    user.balanceUsd = Number((user.balanceUsd + amountUsd).toFixed(2));
    user.ckbBalance = Number((user.ckbBalance + 2500).toFixed(2));
    kugoStore.saveSnapshot();
    res.json({
      user,
      creditedUsd: amountUsd,
      creditedCkb: 2500,
    });
  });

  app.get('/api/me/:handle', async (req, res) => {
    const user = kugoStore.getUser(req.params.handle);
    if (!user) {
      res.status(404).json({ error: 'Kugo @handle not found' });
      return;
    }
    const [node, ckb] = await Promise.all([
      fiberClient.getNodeStatus(kugoStore.channels),
      getCkbChainStatus(),
    ]);
    const payments = kugoStore.getPaymentsForHandle(user.handle);
    res.json({
      user,
      node: {
        ...node,
        ckbTipBlock: ckb.tipBlockNumber,
        ckbRpcConnected: ckb.connected,
      },
      channels: kugoStore.channels,
      payments,
    });
  });

  app.get('/api/channels', async (_req, res) => {
    const node = await fiberClient.getNodeStatus(kugoStore.channels);
    res.json({ node, channels: kugoStore.channels });
  });

  app.post('/api/channels/open', async (req, res) => {
    const parsed = openChannelSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid channel parameters', issues: parsed.error.issues });
      return;
    }
    const peerPubkey = '03' + crypto.randomBytes(32).toString('hex');
    const channel = await fiberClient.openChannel({
      peerName: parsed.data.peerName,
      peerPubkey,
      corridorRegion: parsed.data.corridorRegion,
      asset: parsed.data.asset,
      fundingUsd: parsed.data.fundingUsd,
    });
    kugoStore.channels.unshift(channel);
    kugoStore.saveSnapshot();
    res.status(201).json({ channel });
  });

  app.post('/api/channels/:channelId/close', (req, res) => {
    const ch = kugoStore.channels.find((c) => c.channelId === req.params.channelId);
    if (!ch) {
      res.status(404).json({ error: 'Channel not found' });
      return;
    }
    const openCount = kugoStore.channels.filter((c) => c.state === 'CHANNEL_READY').length;
    if (ch.state === 'CHANNEL_READY' && openCount <= 1) {
      res.status(409).json({ error: 'Keep at least one active Fiber channel open so you can send money.' });
      return;
    }
    ch.state = 'CLOSED';
    kugoStore.saveSnapshot();
    res.json({ channel: ch });
  });

  app.post('/api/invoices', async (req, res) => {
    const parsed = invoiceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid invoice payload', issues: parsed.error.issues });
      return;
    }
    const recipient = kugoStore.getUser(parsed.data.recipientHandle);
    if (!recipient) {
      res.status(404).json({ error: 'Recipient @handle not found' });
      return;
    }

    const quote = calculateCorridorQuote(
      parsed.data.amountLocal,
      parsed.data.currency,
      recipient.homeCurrency,
      parsed.data.asset
    );

    const fiberInv = await fiberClient.createInvoice({
      amountUnits: quote.shannonsOrBaseUnits,
      asset: parsed.data.asset,
      description: parsed.data.memo || `Pay @${recipient.handle} via Kugo Fiber`,
    });

    const invoice: KugoInvoice = {
      id: `inv_${crypto.randomBytes(4).toString('hex')}`,
      invoiceAddress: fiberInv.invoiceAddress,
      paymentHash: fiberInv.paymentHash,
      preimage: fiberInv.preimage,
      recipientHandle: recipient.handle,
      amountLocal: parsed.data.amountLocal,
      currency: parsed.data.currency,
      usdAmount: quote.usdAmount,
      asset: parsed.data.asset,
      memo: parsed.data.memo || `Payment to @${recipient.handle}`,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      expiresAt: fiberInv.expiresAt,
      mode: fiberInv.mode,
    };

    kugoStore.invoices.set(invoice.invoiceAddress, invoice);
    kugoStore.saveSnapshot();
    res.status(201).json({ invoice });
  });

  app.get('/api/invoices/:invoiceAddress', (req, res) => {
    const inv = kugoStore.invoices.get(req.params.invoiceAddress);
    if (!inv) {
      res.status(404).json({ error: 'Fiber invoice not found' });
      return;
    }
    res.json({ invoice: inv });
  });

  app.post('/api/payments/send', async (req, res) => {
    const parsed = sendPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid payment request', issues: parsed.error.issues });
      return;
    }

    const sender = kugoStore.getUser(parsed.data.fromHandle);
    const recipient = kugoStore.getUser(parsed.data.toHandle);
    if (!sender) {
      res.status(404).json({ error: 'Sender @handle not found' });
      return;
    }
    if (!recipient) {
      res.status(404).json({ error: 'Recipient @handle not found' });
      return;
    }
    if (sender.handle === recipient.handle) {
      res.status(400).json({ error: 'Cannot send a payment to yourself' });
      return;
    }

    const toCurrency = parsed.data.toCurrency ?? recipient.homeCurrency;
    const quote = calculateCorridorQuote(
      parsed.data.amountLocal,
      parsed.data.fromCurrency,
      toCurrency,
      parsed.data.asset
    );

    const ckbNeeded = Number(((quote.usdAmount + quote.kugoFeeUsd) * CURRENCIES.CKB.ratePerUsd).toFixed(2));
    if (parsed.data.asset === 'CKB') {
      if (ckbNeeded > sender.ckbBalance) {
        res.status(400).json({ error: 'Not enough CKB balance. Fund your wallet via CKB Testnet Faucet first.' });
        return;
      }
    } else if (quote.usdAmount + quote.kugoFeeUsd > sender.balanceUsd) {
      res.status(400).json({ error: 'Not enough RUSD balance. Deposit Testnet RUSD to your Fiber channel first.' });
      return;
    }

    const existingInvoice = parsed.data.invoiceAddress
      ? kugoStore.invoices.get(parsed.data.invoiceAddress)
      : undefined;

    let invoiceAddress: string;
    let paymentHash: string;
    let preimage: string;

    if (existingInvoice && existingInvoice.status === 'PENDING') {
      invoiceAddress = existingInvoice.invoiceAddress;
      paymentHash = existingInvoice.paymentHash;
      preimage = existingInvoice.preimage;
    } else {
      const fresh = await fiberClient.createInvoice({
        amountUnits: quote.shannonsOrBaseUnits,
        asset: parsed.data.asset,
        description: parsed.data.memo || `Kugo transfer @${sender.handle} -> @${recipient.handle}`,
      });
      invoiceAddress = fresh.invoiceAddress;
      paymentHash = fresh.paymentHash;
      preimage = fresh.preimage;
    }

    const activeChannel =
      kugoStore.channels.find(
        (c) => c.state === 'CHANNEL_READY' && c.asset === parsed.data.asset && c.localBalanceUsd >= quote.usdAmount
      ) ||
      kugoStore.channels.find((c) => c.state === 'CHANNEL_READY');

    if (!activeChannel) {
      res.status(409).json({ error: 'No active Fiber payment channel available. Open a channel first.' });
      return;
    }

    const settled = await fiberClient.sendPayment({
      invoiceAddress,
      paymentHash,
      preimage,
      channelId: activeChannel.channelId,
      feeUsd: quote.kugoFeeUsd,
      fromCountry: sender.country,
      toCountry: recipient.country,
    });

    if (settled.status !== 'Success') {
      res.status(502).json({ error: 'Fiber HTLC verification failed' });
      return;
    }

    if (parsed.data.asset === 'CKB') {
      const ckbSent = Number((quote.usdAmount * CURRENCIES.CKB.ratePerUsd).toFixed(2));
      sender.ckbBalance = Number(Math.max(0, sender.ckbBalance - ckbNeeded).toFixed(2));
      recipient.ckbBalance = Number((recipient.ckbBalance + ckbSent).toFixed(2));
    } else {
      sender.balanceUsd = Number(Math.max(0, sender.balanceUsd - quote.usdAmount - quote.kugoFeeUsd).toFixed(2));
      recipient.balanceUsd = Number((recipient.balanceUsd + quote.usdAmount).toFixed(2));
    }
    sender.totalSavedUsd = Number((sender.totalSavedUsd + quote.savingsVsLegacyUsd).toFixed(2));

    activeChannel.localBalanceUsd = Number(Math.max(0, activeChannel.localBalanceUsd - quote.usdAmount).toFixed(2));
    activeChannel.remoteBalanceUsd = Number((activeChannel.remoteBalanceUsd + quote.usdAmount).toFixed(2));

    if (existingInvoice) {
      existingInvoice.status = 'PAID';
    }

    const payment: KugoPayment = {
      id: `kug_tx_${crypto.randomBytes(3).toString('hex')}`,
      fromHandle: sender.handle,
      toHandle: recipient.handle,
      fromCurrency: parsed.data.fromCurrency,
      toCurrency,
      sendAmountLocal: parsed.data.amountLocal,
      receiveAmountLocal: quote.receiveAmount,
      usdAmount: quote.usdAmount,
      kugoFeeUsd: quote.kugoFeeUsd,
      legacyFeeUsd: quote.legacyFeeUsd,
      savingsUsd: quote.savingsVsLegacyUsd,
      asset: parsed.data.asset,
      memo: parsed.data.memo || `Instant transfer to @${recipient.handle}`,
      method: parsed.data.method,
      status: 'Settled',
      latencyMs: settled.latencyMs,
      channelId: settled.channelId,
      invoiceAddress,
      paymentHash: settled.paymentHash,
      preimage: settled.preimage,
      routeHops: settled.routeHops,
      mode: settled.mode,
      createdAt: settled.settledAt,
    };

    kugoStore.payments.unshift(payment);
    kugoStore.saveSnapshot();

    res.status(201).json({
      payment,
      sender,
      channel: activeChannel,
    });
  });

  if (!process.env.VERCEL) {
    const distDir = path.join(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get(/^(?!\/api).*/, (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isMain) {
  const port = Number(process.env.PORT || 4200);
  const app = createKugoApp();
  app.listen(port, () => {
    console.log(`Kugo Fiber Payment server listening on http://localhost:${port}`);
  });
}
