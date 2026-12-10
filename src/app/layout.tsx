import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './globals.css'
import { Providers } from './providers'

export const metadata: Metadata = {
  title: 'Enugu.fun',
  description: 'Everything you see is stored on Walrus. Everything you pay moves on Arc.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col bg-amber-50 text-amber-950 antialiased">
        <Providers>{children}</Providers>
        <footer className="px-4 py-3 text-center text-xs text-amber-900">
          Independent concept demo. Not affiliated with Nike Lake Resort. Prices and layout are illustrative.
        </footer>
      </body>
    </html>
  )
}
