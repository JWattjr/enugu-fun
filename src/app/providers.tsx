'use client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { WagmiProvider, createConfig, http } from 'wagmi'
import { injected } from 'wagmi/connectors'
import { arc, arcTestnet } from 'viem/chains'
import { chain } from '@/lib/networks'

// MetaMask and Rabby announce themselves (EIP-6963); injected() is the fallback for other wallets.
export const config = createConfig({
  chains: [chain],
  connectors: [injected()],
  transports: { [arc.id]: http(), [arcTestnet.id]: http() },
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
