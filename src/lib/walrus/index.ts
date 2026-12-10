// Walrus storage for Enugu.fun (server and scripts only: the mainnet path holds a Sui key).
// Testnet: the public HTTP publisher. Mainnet: @mysten/walrus with the upload relay, paid by SUI_SECRET_KEY.
// Either way every Blob object ends up owned by VENUE_SUI_ADDRESS: the publisher does it with
// send_object_to; with the SDK we transfer after certification, because certifying needs the owner's
// signature (the SDK's `owner` option only works when owner = signer).
import { walrus } from '../networks.ts'

export type Stored = { blobId: string; objectId: string | null; endEpoch: number | null; fresh: boolean }
export type StoredQuilt = Stored & { patches: { identifier: string; patchId: string }[] }
export type File = { identifier: string; data: Uint8Array | string }

const bytes = (d: Uint8Array | string) => (typeof d === 'string' ? new TextEncoder().encode(d) : d)

function venueAddress() {
  const a = process.env.VENUE_SUI_ADDRESS
  if (!a?.match(/^0x[0-9a-fA-F]{64}$/)) throw new Error('VENUE_SUI_ADDRESS is not set to a Sui address')
  return a
}

function publisherUrl(kind: 'blobs' | 'quilts') {
  return `${walrus.publisher}/v1/${kind}?epochs=${walrus.epochs}&send_object_to=${venueAddress()}`
}

type BlobObject = { id: string | { id: string }; blobId: string; storage?: { endEpoch: number } }
type PublisherResult = {
  newlyCreated?: { blobObject: BlobObject }
  alreadyCertified?: { blobId: string; endEpoch: number }
}
function fromPublisher(r: PublisherResult): Stored {
  if (r.newlyCreated) {
    const o = r.newlyCreated.blobObject
    return { blobId: o.blobId, objectId: typeof o.id === 'string' ? o.id : o.id.id, endEpoch: o.storage?.endEpoch ?? null, fresh: true }
  }
  if (r.alreadyCertified) return { blobId: r.alreadyCertified.blobId, objectId: null, endEpoch: r.alreadyCertified.endEpoch, fresh: false }
  throw new Error(`unexpected publisher response: ${JSON.stringify(r).slice(0, 200)}`)
}

async function publish(url: string, body: BodyInit) {
  const res = await fetch(url, { method: 'PUT', body })
  if (!res.ok) throw new Error(`Walrus publisher ${res.status}: ${(await res.text()).slice(0, 300)}`)
  return res.json()
}

// Mainnet: SDK client and signer, created on first use (loads the encoder's WASM).
async function sdk() {
  const [{ SuiGrpcClient }, { walrus: walrusExt }, { Ed25519Keypair }, { Transaction }] = await Promise.all([
    import('@mysten/sui/grpc'),
    import('@mysten/walrus'),
    import('@mysten/sui/keypairs/ed25519'),
    import('@mysten/sui/transactions'),
  ])
  const key = process.env.SUI_SECRET_KEY
  if (!key) throw new Error('SUI_SECRET_KEY is not set (mainnet uploads pay with it)')
  const signer = Ed25519Keypair.fromSecretKey(key)
  const client = new SuiGrpcClient({ network: walrus.sui, baseUrl: walrus.suiRpc }).$extend(
    walrusExt({ uploadRelay: { host: walrus.uploadRelay!, sendTip: { max: 1_000 } }, storageNodeClientOptions: { timeout: 60_000 } }),
  )
  // Hand a certified Blob object to the venue.
  const giveToVenue = async (blobObject: BlobObject) => {
    const objectId = typeof blobObject.id === 'string' ? blobObject.id : blobObject.id.id
    const tx = new Transaction()
    tx.transferObjects([objectId], venueAddress())
    const r = await signer.signAndExecuteTransaction({ transaction: tx, client })
    if (r.FailedTransaction) throw new Error(`transfer to venue failed: ${r.FailedTransaction.status.error?.message}`)
    await client.core.waitForTransaction({ digest: r.Transaction.digest })
    return objectId
  }
  return { client, signer, giveToVenue }
}

// permanent: nobody, not even the owner (the venue), can delete the blob before it expires. Used for
// receipts and reviews; the venue's own map and offers stay deletable so it can replace them.
// For content already stored as permanent, the publisher answers alreadyCertified and charges nothing.
export async function storeBlob(data: Uint8Array | string, { permanent = false } = {}): Promise<Stored> {
  if (walrus.publisher) return fromPublisher(await publish(publisherUrl('blobs') + (permanent ? '&permanent=true' : ''), bytes(data) as BodyInit))
  const { client, signer, giveToVenue } = await sdk()
  const { blobId, blobObject } = await client.walrus.writeBlob({ blob: bytes(data), deletable: !permanent, epochs: walrus.epochs, signer })
  return { blobId, objectId: await giveToVenue(blobObject as unknown as BlobObject), endEpoch: null, fresh: true }
}

// Many small files in one quilt: one storage fee instead of one per file. Identifiers are file names.
export async function storeQuilt(files: File[]): Promise<StoredQuilt> {
  if (walrus.publisher) {
    const form = new FormData()
    for (const f of files) form.append(f.identifier, new Blob([bytes(f.data) as BlobPart]), f.identifier)
    const r: { blobStoreResult: PublisherResult; storedQuiltBlobs: { identifier: string; quiltPatchId: string }[] } = await publish(publisherUrl('quilts'), form)
    return { ...fromPublisher(r.blobStoreResult), patches: r.storedQuiltBlobs.map((p) => ({ identifier: p.identifier, patchId: p.quiltPatchId })) }
  }
  const { client, signer, giveToVenue } = await sdk()
  const r = await client.walrus.writeQuilt({ blobs: files.map((f) => ({ identifier: f.identifier, contents: bytes(f.data) })), deletable: true, epochs: walrus.epochs, signer })
  return {
    blobId: r.blobId,
    objectId: await giveToVenue(r.blobObject as unknown as BlobObject),
    endEpoch: null,
    fresh: true,
    patches: r.index.patches.map((p) => ({ identifier: p.identifier, patchId: p.patchId })),
  }
}

// Reads go through the aggregator. Right after an upload a cached 404 is possible, so retry a few times.
export async function readPath(path: string, tries = 5): Promise<Response> {
  for (let i = 0; ; i++) {
    const res = await fetch(`${walrus.aggregator}/v1/${path}`, { cache: 'no-store' })
    if (res.ok || res.status !== 404 || i >= tries - 1) return res
    await new Promise((r) => setTimeout(r, 700 * (i + 1)))
  }
}

async function read(path: string) {
  const res = await readPath(path)
  if (!res.ok) throw new Error(`Walrus read ${path}: ${res.status}`)
  return new Uint8Array(await res.arrayBuffer())
}

export const readBlob = (blobId: string) => read(`blobs/${blobId}`)
export const readQuiltFile = (quiltId: string, identifier: string) => read(`blobs/by-quilt-id/${quiltId}/${encodeURIComponent(identifier)}`)
