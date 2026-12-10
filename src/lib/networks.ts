import { arc, arcTestnet } from 'viem/chains'

// One switch for Arc and Walrus together.
export const NETWORK = process.env.NEXT_PUBLIC_NETWORK === 'mainnet' ? 'mainnet' : 'testnet'

// blockTime makes viem poll receipts every 500 ms instead of its 4 s default (Arc blocks are ~0.5 s).
const networks = {
  testnet: {
    chain: { ...arcTestnet, blockTime: 500 },
    walrus: {
      publisher: 'https://publisher.walrus-testnet.walrus.space',
      aggregator: 'https://aggregator.walrus-testnet.walrus.space',
      epochs: 50,
      explorer: 'https://walruscan.com/testnet',
    },
  },
  mainnet: {
    chain: { ...arc, blockTime: 500 },
    walrus: {
      uploadRelay: 'https://upload-relay.mainnet.walrus.space',
      aggregator: 'https://aggregator.walrus-mainnet.walrus.space',
      epochs: 26,
      explorer: 'https://walruscan.com/mainnet',
    },
  },
} as const

export const { chain, walrus } = networks[NETWORK]
