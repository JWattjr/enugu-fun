'use client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { WagmiProvider, createConfig, fallback, http } from 'wagmi'
import { injected } from 'wagmi/connectors'
import { arc, arcTestnet } from 'viem/chains'
import { chain } from '@/lib/networks'

// Reads go to our own /api/rpc first (same origin, so extensions and flaky routes to a third-party
// RPC can't block them), then straight to each official Arc endpoint. Wallets send transactions
// through their own RPC.
const transport = fallback([http('/api/rpc'), ...chain.rpcUrls.default.http.map((url) => http(url))])

// MetaMask and Rabby announce themselves (EIP-6963); injected() is the fallback for other wallets.
export const config = createConfig({
  chains: [chain],
  connectors: [injected()],
  transports: { [arc.id]: transport, [arcTestnet.id]: transport },
  ssr: true,
})

declare module 'wagmi' {
  interface Register {
    config: typeof config
  }
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient())
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  )
}
