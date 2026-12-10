import type { StyleName } from '@/map/kit/style'
import { Frames } from './Frames'

// Style frames: /dev/styles shows all three side by side, /dev/styles?style=toon shows one full size.
export default async function Page({ searchParams }: { searchParams: Promise<{ style?: StyleName; close?: string }> }) {
  const { style, close } = await searchParams
  return <Frames only={style} close={close !== undefined} />
}
