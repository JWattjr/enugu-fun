import { kit } from './kit/shapes.ts'
import { nikeLake } from './venues/nike-lake/landmarks.ts'

// Every piece the map can draw from code: the shared kit plus each venue's landmarks. The same names,
// with '/' turned into '--' and '.glb' added, are the file names in a venue's Walrus kit quilt.
export const builders = { ...kit, ...nikeLake }
export const glbName = (source: string) => `${source.replace(/\//g, '--')}.glb`
