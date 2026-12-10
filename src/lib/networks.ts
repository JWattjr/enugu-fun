import { arc, arcTestnet } from 'viem/chains'

// One switch for Arc and Walrus together.
export const NETWORK = process.env.NEXT_PUBLIC_NETWORK === 'mainnet' ? 'mainnet' : 'testnet'

type WalrusConfig = {
  aggregator: string
  publisher?: string // testnet: public HTTP publisher
  uploadRelay?: string // mainnet: SDK + upload relay (there is no public mainnet publisher)
  sui: 'testnet' | 'mainnet'
  suiRpc: string
  epochs: number // testnet epochs last 1 day, mainnet 2 weeks
  walruscan: string
  suiscan: string
}

// blockTime makes viem poll receipts every 500 ms instead of its 4 s default (Arc blocks are ~0.5 s).
const networks = {
  testnet: {
    chain: { ...arcTestnet, blockTime: 500 },
    walrus: {
      aggregator: 'https://aggregator.walrus-testnet.walrus.space',
      publisher: 'https://publisher.walrus-testnet.walrus.space',
      sui: 'testnet',
      suiRpc: 'https://fullnode.testnet.sui.io:443',
      epochs: 50,
      walruscan: 'https://walruscan.com/testnet',
      suiscan: 'https://suiscan.xyz/testnet',
    } satisfies WalrusConfig,
  },
  mainnet: {
    chain: { ...arc, blockTime: 500 },
    walrus: {
      aggregator: 'https://aggregator.walrus-mainnet.walrus.space',
      uploadRelay: 'https://upload-relay.mainnet.walrus.space',
      sui: 'mainnet',
      suiRpc: 'https://fullnode.mainnet.sui.io:443',
      epochs: 26,
      walruscan: 'https://walruscan.com/mainnet',
      suiscan: 'https://suiscan.xyz/mainnet',
    } satisfies WalrusConfig,
  },
} as const

export const chain = networks[NETWORK].chain
export const walrus: WalrusConfig = networks[NETWORK].walrus

// Explorer links for the evidence shown in the UI.
export const links = {
  tx: (hash: string) => `${chain.blockExplorers.default.url}/tx/${hash}`,
  address: (address: string) => `${chain.blockExplorers.default.url}/address/${address}`,
  blob: (blobId: string) => `${walrus.walruscan}/blob/${blobId}`,
  suiObject: (id: string) => `${walrus.suiscan}/object/${id}`,
  suiAccount: (address: string) => `${walrus.suiscan}/account/${address}`,
}
