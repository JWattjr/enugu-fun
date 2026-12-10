import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { contract, deployment } from '@/lib/contract'
import { chain, links } from '@/lib/networks'
import './globals.css'
import { Providers } from './providers'

const description = 'Book activities at Nike Lake Resort, Enugu, on a cartoon 3D map. Pay in USDC on Arc; the map, offers, receipts and reviews live on Walrus. Independent concept demo.'
export const metadata: Metadata = {
  title: 'Enugu.fun',
  description,
  openGraph: { title: 'Enugu.fun', description, siteName: 'Enugu.fun', type: 'website' },
  twitter: { card: 'summary_large_image', title: 'Enugu.fun', description },
}

const SOURCE = process.env.NEXT_PUBLIC_SOURCE_URL
const link = 'underline decoration-amber-900/40 underline-offset-2 hover:decoration-amber-900'

export default function RootLayout({ children }: { children: ReactNode }) {
  const venueSui = deployment?.seed?.venueSuiAddress
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col bg-amber-50 text-amber-950 antialiased">
        <Providers>{children}</Providers>
        <footer className="space-y-0.5 px-4 py-3 text-center text-xs text-amber-900">
          <p>Independent concept demo. Not affiliated with Nike Lake Resort. Prices and layout are illustrative.</p>
          <p>
            {contract.address && (
              <a className={link} href={links.address(contract.address)} target="_blank" rel="noreferrer">
                Contract on {chain.name}
              </a>
            )}
            {venueSui && (
              <>
                {' · '}
                <a className={link} href={links.suiAccount(venueSui)} target="_blank" rel="noreferrer">
                  Map files owned by the venue
                </a>
              </>
            )}
            {' · '}
            <Link className={link} href="/how">
              How it works
            </Link>
            {' · '}
            <Link className={link} href="/staff">
              Staff check-in
            </Link>
            {SOURCE && (
              <>
                {' · '}
                <a className={link} href={SOURCE} target="_blank" rel="noreferrer">
                  Source code
                </a>
              </>
            )}
          </p>
        </footer>
      </body>
    </html>
  )
}
