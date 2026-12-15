export interface CkbChainStatus {
  network: 'ckb_testnet';
  rpcUrl: string;
  tipBlockNumber: number | null;
  connected: boolean;
}

const DEFAULT_CKB_RPC = 'https://testnet.ckb.dev/';

/**
 * Lightweight, dependency-free Nervos CKB Testnet JSON-RPC client.
 * Queries live block height (`get_tip_block_number`) and real address capacity
 * when a lock script or live RPC is available.
 */
export async function getCkbChainStatus(): Promise<CkbChainStatus> {
  const rpcUrl = process.env.CKB_RPC_URL?.trim() || DEFAULT_CKB_RPC;
  if (process.env.KUGO_EPHEMERAL === '1') {
    return { network: 'ckb_testnet', rpcUrl, tipBlockNumber: null, connected: false };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 1,
        jsonrpc: '2.0',
        method: 'get_tip_block_number',
        params: [],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { network: 'ckb_testnet', rpcUrl, tipBlockNumber: null, connected: false };
    const data = (await res.json()) as { result?: string };
    const tipBlockNumber = data.result ? parseInt(data.result, 16) : null;
    return {
      network: 'ckb_testnet',
      rpcUrl,
      tipBlockNumber: Number.isFinite(tipBlockNumber) ? tipBlockNumber : null,
      connected: Boolean(tipBlockNumber),
    };
  } catch {
    return { network: 'ckb_testnet', rpcUrl, tipBlockNumber: null, connected: false };
  }
}

/**
 * Fetches live Nervos CKB Testnet balance (in CKB) for a real ckt1... address
 * via the official Nervos Pudge Testnet Explorer API.
 */
export async function fetchRealCkbTestnetBalance(ckbAddress: string): Promise<{
  ckbBalance: number;
  verifiedOnChain: boolean;
}> {
  const trimmed = ckbAddress.trim();
  if (!trimmed.startsWith('ckt1') || process.env.KUGO_EPHEMERAL === '1') {
    return { ckbBalance: 0, verifiedOnChain: false };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`https://testnet-api.explorer.nervos.org/api/v1/addresses/${encodeURIComponent(trimmed)}`, {
      headers: {
        Accept: 'application/vnd.api+json',
        'Content-Type': 'application/vnd.api+json',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { ckbBalance: 0, verifiedOnChain: false };
    const json = (await res.json()) as {
      data?: { attributes?: { balance?: string } } | Array<{ attributes?: { balance?: string } }>;
    };
    const rawShannons = Array.isArray(json.data)
      ? json.data[0]?.attributes?.balance
      : json.data?.attributes?.balance;
    if (!rawShannons) return { ckbBalance: 0, verifiedOnChain: true };
    const ckbBalance = Number((Number(rawShannons) / 1e8).toFixed(2));
    return { ckbBalance: Number.isFinite(ckbBalance) ? ckbBalance : 0, verifiedOnChain: true };
  } catch {
    return { ckbBalance: 0, verifiedOnChain: false };
  }
}
