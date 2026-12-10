import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Header } from '@/components/Header'
import { contract, deployment } from '@/lib/contract'
import { chain, links, NETWORK } from '@/lib/networks'

export const metadata: Metadata = { title: 'How it works · Enugu.fun' }

const link = 'underline decoration-amber-900/40 underline-offset-2 hover:decoration-amber-900'
const card = 'rounded-2xl border-2 border-amber-950 bg-amber-50 p-4 shadow-[0_3px_0_#451a03]'
const kept = NETWORK === 'mainnet' ? 'about a year' : 'about 50 days on testnet'

function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className={link} href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

const steps = [
  ['Explore the map', 'The resort’s map, activities and prices are files on Walrus, owned by the venue. A pointer on Arc says which version is current, so you see what the venue published.'],
  ['Pay in USDC on Arc', 'Pick an option and confirm once in your wallet. USDC is Arc’s own currency, so there is no separate approval step, and the contract accepts only the listed price. It settles in about a second for about half a US cent.'],
  ['Keep your receipt', 'Your receipt is stored on Walrus and its fingerprint is recorded on Arc, so anyone can check it was not changed. After staff check you in, you can rate the visit.'],
]

const faq: [string, ReactNode][] = [
  [
    'Do I need a crypto wallet?',
    <>
      Yes, for now: a browser wallet such as MetaMask or Rabby, holding USDC on Arc. On testnet the USDC is free from <Out href="https://faucet.circle.com">Circle’s faucet</Out>.
    </>,
  ],
  ['What does it cost?', 'The demo price of the option (0.10 to 0.90 USDC) plus a network fee of about half a cent, also in USDC. Every receipt shows the exact fee in dollars.'],
  ['How fast is it?', 'Arc confirms a payment in about a second (1.4 to 1.5 s in our tests). The receipt follows within seconds, once Walrus has stored it.'],
  ['What is public?', 'Everything on Arc and Walrus is public. No names, emails, phone numbers or messages are stored: a receipt holds the activity, the price, the wallet address and the transaction, and a review holds only stars and tags from a fixed list.'],
  ['Can the venue delete a bad review?', `No. Only tickets that staff checked in can be reviewed, once each. Reviews and receipts are permanent Walrus blobs: nobody, the venue included, can delete them before they expire (${kept}).`],
  ['Is this Nike Lake Resort’s website?', 'No. It is an independent concept demo, not affiliated with Nike Lake Resort. Prices and layout are illustrative.'],
]

// Plain-language explainer, and links to check every claim without a wallet.
export default function How() {
  const seed = deployment?.seed
  return (
    <main className="flex flex-1 flex-col">
      <Header />
      <div className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 pb-8">
        <div>
          <h1 className="text-2xl font-bold">How Enugu.fun works</h1>
          <p className="text-sm text-amber-900">A cartoon map of Nike Lake Resort in Enugu: book an activity, pay in USDC, and keep a receipt nobody can quietly change.</p>
        </div>
        <ol className="grid gap-3 sm:grid-cols-3">
          {steps.map(([title, body], i) => (
            <li key={title} className={card}>
              <p className="font-mono text-xs text-amber-900">0{i + 1}</p>
              <h2 className="font-bold">{title}</h2>
              <p className="mt-1 text-sm">{body}</p>
            </li>
          ))}
        </ol>
        <section aria-labelledby="check" className={card}>
          <h2 id="check" className="font-bold">
            Check it yourself, no wallet needed
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            <li>
              Open the{' '}
              <Link className={link} href="/">
                map
              </Link>{' '}
              and press <span className="font-semibold">Evidence</span>: each step links to its Arc transaction and its Walrus file.
            </li>
            {seed?.demoBuyer && (
              <li>
                <Link className={link} href={`/tickets?address=${seed.demoBuyer}`}>
                  See a real booking
                </Link>
                : tickets with their receipts, a check-in and a review, read from Arc and Walrus.
              </li>
            )}
            {contract.address && (
              <li>
                The <Out href={links.address(contract.address)}>EnuguFun contract</Out> on {chain.name}.
              </li>
            )}
            {seed && (
              <li>
                The map’s <Out href={links.blob(seed.manifest.blobId)}>manifest on Walrus</Out>
                {seed.txs.setManifest && (
                  <>
                    , made current by <Out href={links.tx(seed.txs.setManifest)}>this transaction on Arc</Out>
                  </>
                )}
                .
              </li>
            )}
            {seed?.venueSuiAddress && (
              <li>
                The <Out href={links.suiAccount(seed.venueSuiAddress)}>venue’s account on Sui</Out>, which owns the map files on Walrus.
              </li>
            )}
          </ul>
        </section>
        <section aria-labelledby="faq">
          <h2 id="faq" className="mb-2 font-bold">
            Questions
          </h2>
          <div className="space-y-2">
            {faq.map(([q, a]) => (
              <details key={q} className="rounded-xl border-2 border-amber-950/30 bg-amber-50 px-4 py-2 open:border-amber-950">
                <summary className="cursor-pointer font-semibold">{q}</summary>
                <p className="mt-1 text-sm">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}
