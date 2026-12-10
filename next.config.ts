import type { NextConfig } from 'next'

const config: NextConfig = {
  devIndicators: false, // the dev badge would show up in screen recordings
  serverExternalPackages: ['@mysten/walrus', '@mysten/walrus-wasm'], // the Walrus SDK loads its WASM from node_modules
}

export default config
