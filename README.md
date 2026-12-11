# Enugu.fun

Book activities at Nike Lake Resort, Enugu, on a cartoon 3D map, and pay in USDC on Arc. The map, the offers, every receipt and every review are files on Walrus, owned by the venue and anchored on Arc.

> Everything you see is stored on Walrus. Everything you pay moves on Arc.

Independent concept demo. Not affiliated with Nike Lake Resort. Prices and layout are illustrative.

- **Live site (Arc Testnet, free to try):** https://enugu-fun.vercel.app
- **Demo video:** _to add_

This build runs on Arc Testnet and Walrus Testnet. The same code and scripts run on mainnet (`NEXT_PUBLIC_NETWORK=mainnet`, plus `--mainnet` on each script), but nothing is deployed there yet.

## For judges: check it in two minutes, no wallet needed

| Do this | You see |
| --- | --- |
| Open the site | The map of Nike Lake Resort. The badge at the top left says it was loaded from Walrus through the pointer on Arc, and counts the bookings paid on Arc. |
| Press **Evidence** | Every step with its proof: the `setManifest` transaction and the manifest blob, the quilt of 37 map pieces, and the chosen option's offer blob and `setOffer` transaction. |
| In Evidence, open **see a real booking** | Tickets read from Arc, each with its receipt (fee in dollars), plus a staff check-in and a verified-visit review, all linked to Arc and Walrus. |
| Open a receipt on Walruscan, then its **Anchored on Arc** transaction | The `issueReceipt` call carries the receipt's keccak256. `cast keccak "$(curl -s <aggregator>/v1/blobs/<blobId>)"` gives the same value. |
| Open **Map files owned by the venue** in the footer | The venue's Sui account, which owns the Blob objects for the map, offers, receipts and reviews. |
| Open **How it works** | The plain-language version, with a short FAQ. |

To book, connect MetaMask or Rabby on Arc Testnet, get USDC from [Circle's faucet](https://faucet.circle.com), pick an activity and press **Book**. `/?demo` plays the flyover and books the first featured activity; the wallet still asks you to approve.

## What it is

A tourist opens a cartoon map of the resort drawn to scale from OpenStreetMap and taps an activity: boat rides, quad bikes, the upside-down house, horse riding and the rest. The card shows the options, a price range and the terms. **Book** pays in USDC on Arc with one wallet confirmation. A receipt is then written to Walrus and anchored on Arc, and the card shows how long the payment took to settle and the fee in dollars. **Demo support** opens WhatsApp.

At the gate, staff check the ticket in on `/staff`. The visitor can then leave a verified-visit review: stars plus tags from a fixed list. The contract only accepts a review for a checked-in ticket, from its owner, once.

## How Arc is used

- **USDC is the gas token, so a booking is one transaction.** `purchase(offerId)` sends the price as `msg.value` (18-decimal native units). There is no ERC-20 approve step, and the contract rejects any amount other than the listed price.
- **Fast and cheap, shown on every receipt.** A payment settled in 1.41 s and 1.46 s in our end-to-end runs, for a fee of $0.0064 and $0.0051.
- **One contract, [`EnuguFun`](contracts/contracts/EnuguFun.sol).** It holds venues, offers (price plus the offer's Walrus blob ID as `bytes32`) and tickets. Payments are credited to the venue, and its operator withdraws them.
- **Every step is anchored:**
  - `setManifest` points to the venue's map on Walrus.
  - `setOffer` sets each price and offer document.
  - `issueReceipt` records the receipt's blob ID and keccak256.
  - `redeem` is the staff check-in.
  - `attachReview` is called by the ticket owner, once, after check-in.
- **Built with Arc Studio.** The contract was generated from our brief ([contracts/arc-studio-prompt.md](contracts/arc-studio-prompt.md)), passed 77 Foundry tests, and was deployed and source-verified on Arc Testnet.
- **Reads go through a same-origin proxy.** The app reads through a read-only proxy (`/api/rpc`), falling back to every public Arc endpoint, so a blocked RPC doesn't break the page.

## How Walrus is used

- **The venue's content.** Three kinds of file:
  - a manifest (layout, terrain, activities, about 200 KB);
  - 18 offer documents;
  - one quilt of 37 GLB map pieces (one storage fee for all of them).

  All are owned by the venue's Sui address: on testnet the publisher's `send_object_to` handles it; on mainnet the SDK with the upload relay stores them and the server transfers each object after certification.
- **Pointers on Arc.** Blob IDs are 32 bytes, stored on Arc as `bytes32`.
- **Receipts and reviews:**
  - The server writes them only after checking the facts on Arc.
  - They are stored as **permanent** blobs, so nobody can delete them before they expire, not even the venue.
  - Their JSON is deterministic, so storing one again returns `alreadyCertified` and costs nothing.
- **Reads.** They go through our cached proxy (`/api/walrus/...`), because public aggregators don't guarantee CORS. A 404 right after an upload is retried. The map draws pieces built in code straight away, then swaps in the pieces from Walrus as they arrive.
- **Privacy.** Walrus is public, so no names, emails, phone numbers or messages are stored. A receipt holds the activity, price, wallet address and transaction. A review holds only stars and preset tags.

## Proof on Arc Testnet

| What | Link |
| --- | --- |
| EnuguFun contract | [0x7a39…28F2](https://explorer.testnet.arc.io/address/0x7a390De35fE8450878CD9989890448Fd4DD728F2) (deployed in [0x1506…9206](https://explorer.testnet.arc.io/tx/0x15060f36b0b3b8b37b5c9560ab98f815a0c7652002fa9a0ca7dfe78f98189206)) |
| Venue 1 added | [addVenue](https://explorer.testnet.arc.io/tx/0xcf74b2ca9593985b93e60126d02ffe1401734f80c60e92b3cc4120a3f5490407) |
| Map pointer set | [setManifest](https://explorer.testnet.arc.io/tx/0x0c85d2ddc7394a737ef00002c530c102af42a413c738ce733781d1d4e6364e56) → manifest [b9V_dV…R_Go](https://walruscan.com/testnet/blob/b9V_dVu3zaOitNEXaUqCsrDiSnD3Lp9XDabc0ZaR_Go) |
| Map pieces | quilt [0dJ-5x…w5k0](https://walruscan.com/testnet/blob/0dJ-5xaoRtC2p_gru2p91m-arWcUccm0Sz6aNMEw5k0) (37 GLB files) |
| Venue's files | [Sui account 0xbc20…206e](https://suiscan.xyz/testnet/account/0xbc2073619effa5281bd26236da8edfd38e5a4a36aac0621a106384165e48206e) |
| Purchase (ticket #3, 0.10 USDC) | [0x24d0…453a](https://explorer.testnet.arc.io/tx/0x24d039eb9ce3d1d9c27b78389bfe11216cf7212819532ba2b29c9a977b6f453a): settled in 1.46 s, fee $0.0051 |
| Its receipt | [5b59KF…RIXg](https://walruscan.com/testnet/blob/5b59KFPp2gvFjfgG8QWyqTXSQoSddvlZ59XJbb9RIXg), anchored in [0x44be…97bb](https://explorer.testnet.arc.io/tx/0x44be930c1c00201f122fd43ef965b7c20bc337632be3ffb53e778f884eab97bb) |
| Staff check-in | [redeem 0x77b2…fe37](https://explorer.testnet.arc.io/tx/0x77b22b5df79ce417848243d49e87f52b48ef02a3861c109591d1e9f2b6ecfe37) |
| Verified-visit review | [wuqsGy…oH7A](https://walruscan.com/testnet/blob/wuqsGy1nSe8923tUQquSxyJVg40M1pH7oeGFf5OoH7A), anchored by the ticket owner in [0x51d3…e25d](https://explorer.testnet.arc.io/tx/0x51d3034c800fb570c8275aba7fbb72b707e655cf42486040e158d0813904e25d) |

Every ID is also in [deployments.json](deployments.json).

## Trust model: what you still trust us for

- **The operator key** sits on our server. It issues receipts and checks tickets in. It can't change a receipt or review once it is anchored, and the only money it can move is a venue's balance, to that venue's operator.
- **Prices.** The admin key adds venues, and the operator sets offers and prices. Each ticket records the offer document and the amount at the moment of purchase.
- **Payments.** A venue's operator is fixed when the venue is added: no function can change it, so nobody can redirect that venue's payments.
- **Check-in** uses one shared staff code, and staff compare the wallet by eye. Per-staff accounts and a signed QR pass would come next.
- **Our server pays for Walrus storage.** It builds receipts only from on-chain facts and the venue's Walrus documents.
- **Fallback copy.** If Arc or Walrus can't be reached, the app shows a bundled copy of the map, and the badge says so.
- **Expiry.** Walrus blobs last 50 epochs on testnet (about 50 days) and 26 on mainnet (about a year), and must be extended after that.

## Failure modes it handles

| If | Then |
| --- | --- |
| The price changed after the page loaded | Book reads the live price from Arc first, and the contract rejects any other amount. |
| The receipt call runs twice, or two calls race | `/api/receipt` checks Arc first. The loser of a race returns the winner's receipt, and the content is the same either way. |
| Payment went through but the receipt didn't | The browser remembers the purchase, and **Get missing receipts** on My tickets asks again. |
| A public RPC is blocked or flaky | The page reads through the same-origin proxy, falling back across every Arc endpoint. |
| Walrus is slow, or returns 404 just after an upload | The proxy retries, and the map shows pieces built in code until the Walrus ones arrive. |
| A ticket is checked in twice | The contract allows one `redeem`, and the page says "already checked in". |
| Someone reviews a ticket they don't own | `/api/review` needs the owner's signature, and the contract accepts only the owner, once, after check-in. |
| The venue wants a bad review gone | Reviews are permanent blobs and can't be deleted before they expire. |
| The seed script is run again | Unchanged files are skipped by content hash, and on-chain values are set only when they differ. |

## Circle tools used

- **Arc:** USDC as the gas token and as the payment.
- **Arc Studio:** contract generation, the Foundry tests and the testnet deploy.
- **Circle faucet:** testnet USDC.

## How AI was used

The team wrote the brief, chose the scope and phases, and approved every on-chain step and every spend. Claude Code (Anthropic) researched the resort from public sources, wrote the app, scripts and docs, and ran the tests and deploys. Arc Studio generated and tested the Solidity contract from our brief. No AI model holds a key or decides anything at runtime.

## Run it

You need Node 24 and pnpm 10.

```bash
pnpm install
cp .env.example .env.local    # then fill it in (see below)
pnpm dev                      # http://localhost:3000
```

| Command | Does |
| --- | --- |
| `node scripts/nike-lake.ts` | Rebuilds the map manifest and offers from the OpenStreetMap extract |
| `node --env-file=.env.local scripts/deploy.ts` | Deploys EnuguFun (testnet was deployed with Arc Studio) |
| `node --env-file=.env.local scripts/seed.ts` | Uploads the map pieces, manifest and offers to Walrus, then sets the venue, pointer and prices on Arc |
| `node --env-file=.env.local scripts/e2e.ts [offerId]` | Runs the whole flow: purchase, receipt, check-in and review, with every check |
| `.\scripts\vercel-secrets.ps1` | Adds `OPERATOR_PRIVATE_KEY` and `STAFF_CODE` from `.env.local` to the linked Vercel project (run it yourself) |
| `node scripts/warm.ts <site URL>` | After each deploy: reads the offers and map pieces once through the site, so visitors get them from the CDN instead of a cold Walrus aggregator |
| `/dev/export` (in the running app) | Previews and downloads every map piece as `.glb` |

On mainnet, set `NEXT_PUBLIC_NETWORK=mainnet` and add `--mainnet` to each script; they refuse to spend real money without it. The contract's Foundry project is in [contracts/](contracts/).

## Environment variables

| Variable | Where | What |
| --- | --- | --- |
| `NEXT_PUBLIC_NETWORK` | app, scripts | `testnet` or `mainnet` (switches Arc and Walrus together) |
| `NEXT_PUBLIC_VENUE_ID` | app | The venue to show (1 = Nike Lake Resort) |
| `NEXT_PUBLIC_SUPPORT_WHATSAPP` | app | WhatsApp number for Demo support, digits with country code |
| `NEXT_PUBLIC_SOURCE_URL` | app | Link to the source code in the footer (optional) |
| `DEPLOYER_PRIVATE_KEY` | scripts | Arc admin: deploys and adds venues. Keep it off the server. |
| `OPERATOR_PRIVATE_KEY` | server, scripts | Venue operator: prices, receipts, check-ins |
| `STAFF_CODE` | server | Code typed on `/staff`. Check-in is off without it. |
| `VENUE_SUI_ADDRESS` / `VENUE_SUI_SECRET_KEY` | server, scripts | The Sui account that owns the venue's Walrus files |
| `SUI_SECRET_KEY` | server, scripts (mainnet) | Pays for Walrus uploads in SUI and WAL |
| `BUYER_PRIVATE_KEY` | e2e only | The buyer in `e2e.ts` (on testnet the deployer is used if unset) |

Private keys live only in `.env.local`, which is ignored by git, and in the server's environment.

## Networks

| | Testnet | Mainnet |
| --- | --- | --- |
| Arc | Arc Testnet, chain 5042002, `rpc.testnet.arc.io`, [explorer.testnet.arc.io](https://explorer.testnet.arc.io) | Arc, chain 5042, `rpc.mainnet.arc.io`, [explorer.arc.io](https://explorer.arc.io) |
| Walrus writes | Public publisher | SDK with the upload relay (there is no public mainnet publisher) |
| Walrus reads | `aggregator.walrus-testnet.walrus.space` | `aggregator.walrus-mainnet.walrus.space` |
| Storage | 50 epochs (about 50 days) | 26 epochs (about a year) |

## Demo steps

1. Open `/?demo` with a wallet connected on Arc. The flyover plays, the Boat rides card opens, and Book is pressed for you.
2. Approve in the wallet. The card shows the settle time and the fee in dollars, then the receipt. Evidence opens with all four steps linked.
3. Open **My tickets**: the ticket, its receipt and a note to show at the entrance.
4. On `/staff` (another tab or phone), enter the staff code and the ticket number, then press **Check in**.
5. Back on **My tickets**, rate the visit: sign (free), then confirm the anchor. The review appears on the activity's card.
6. Open **How it works** and walk through the no-wallet checks.

## Known limits

- **Testnet only, for now.** The mainnet scripts are ready but haven't been run.
- **A wallet is required.** You need a browser wallet holding USDC on Arc; there are no passkeys or card payments in this build.
- **Check-in is basic.** It uses one shared staff code, with no per-staff accounts and no signed QR passes.
- **No refunds.** A payment is credited to the venue when it is made.
- **Live numbers scale with tickets.** `/api/stats` reads every ticket on each request (cached for about 10 s). That's fine for hundreds of tickets; past that it should index events.
- **Demo content.** Prices are demo prices (0.10 to 0.90 USDC) and the layout is illustrative. Some activity positions are approximate (see below).
- **Slow first load of map pieces.** The first read of the map-piece quilt from a cold aggregator can take a while; the map shows pieces built in code meanwhile.

## Map data

- **Base map.** The shoreline, island, buildings and roads come from OpenStreetMap (© OpenStreetMap contributors, ODbL), in metres around the lake, drawn to scale.
- **Measured from satellite imagery:** pool, tennis, basketball and volleyball courts, gazebo and jetty.
- **Approximate:** quad track, horse paddock, archery, paintball, climbing wall, upside-down house and cycling.
- **From map pins:** the spa and the paintball arena.
- **Sources for the activities:** the resort's public listings. The climbing wall and the crocodiles are reported by visitors but not confirmed in public sources. Golf appears to be off-site and is not drawn.

## Stack

Next.js 16, React 19, TypeScript 7, Tailwind 4, wagmi 3 and viem 2, three.js with React Three Fiber, `@mysten/walrus` and `@mysten/sui`, and Solidity 0.8.28 with Foundry for the contract.
