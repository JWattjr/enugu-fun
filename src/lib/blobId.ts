// Walrus blob IDs are 32 bytes written as unpadded URL-safe base64; on Arc they are stored as bytes32.
// Browser and Node both have atob/btoa, so this works on either side.

export function blobIdToHex(id: string): `0x${string}` {
  const bin = atob(id.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (id.length % 4)) % 4))
  if (bin.length !== 32) throw new Error(`not a 32-byte blob id: ${id}`)
  return `0x${Array.from(bin, (c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')}`
}

export function hexToBlobId(hex: string): string {
  const bytes = hex.replace(/^0x/, '').match(/../g) ?? []
  return btoa(String.fromCharCode(...bytes.map((b) => parseInt(b, 16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export const ZERO32 = `0x${'0'.repeat(64)}`
