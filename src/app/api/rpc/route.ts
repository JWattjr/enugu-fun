import { chain } from '@/lib/networks'

export const runtime = 'nodejs'

// Same-origin JSON-RPC proxy for the app's reads, so a browser extension, VPN or flaky route to a
// third-party RPC cannot leave the map without its Arc data. Read-only methods only (wallets send
// transactions through their own RPC), tried against each official Arc endpoint in turn.
const READ = new Set([
  'eth_chainId', 'net_version', 'eth_blockNumber', 'eth_call', 'eth_estimateGas', 'eth_getBalance', 'eth_getCode',
  'eth_getTransactionCount', 'eth_getTransactionByHash', 'eth_getTransactionReceipt', 'eth_getBlockByNumber',
  'eth_getBlockByHash', 'eth_gasPrice', 'eth_maxPriorityFeePerGas', 'eth_feeHistory',
])
const UPSTREAMS = chain.rpcUrls.default.http

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const calls: { method?: string }[] = Array.isArray(body) ? body : [body]
  if (!body || calls.length === 0 || calls.length > 100 || calls.some((c) => !READ.has(c?.method ?? '')))
    return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32601, message: 'Only read methods are proxied' } }, { status: 400 })
  for (const url of UPSTREAMS) {
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8_000) })
      if (res.ok) return new Response(res.body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
    } catch {
      // try the next endpoint
    }
  }
  return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'All Arc RPC endpoints failed' } }, { status: 502 })
}
