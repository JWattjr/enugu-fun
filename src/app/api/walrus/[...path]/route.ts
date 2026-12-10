import { readPath } from '@/lib/walrus'

export const runtime = 'nodejs'

// Only the aggregator's read paths: a blob by ID, a quilt file by quilt ID + name, or by patch ID.
const ALLOWED = /^blobs\/(?:[\w-]{43}|by-quilt-id\/[\w-]{43}\/[\w.-]+|by-quilt-patch-id\/[\w-]+)$/

// Cached read proxy to the Walrus aggregator (public aggregators don't promise CORS). Blob IDs are
// content hashes, so a successful read never changes and can be cached for a year by browsers and the CDN.
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join('/')
  if (!ALLOWED.test(path)) return new Response('Not found', { status: 404 })
  const res = await readPath(path)
  if (!res.ok) return new Response(res.status === 404 ? 'Not found on Walrus' : 'Walrus aggregator error', { status: res.status === 404 ? 404 : 502, headers: { 'cache-control': 'no-store' } })
  return new Response(res.body, {
    headers: {
      'content-type': path.endsWith('.glb') ? 'model/gltf-binary' : (res.headers.get('content-type') ?? 'application/octet-stream'),
      'cache-control': 'public, max-age=31536000, s-maxage=31536000, immutable', // s-maxage: Vercel's CDN keeps it too
    },
  })
}
