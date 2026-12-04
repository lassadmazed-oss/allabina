export const MARKER: string
export function patchReactDomSource(src: string): {
  status: 'patched' | 'already' | 'upstream' | 'unknown'
  code: string
  reason?: string
}
export function reactDomClientFiles(nextDir: string): string[]
export function run(opts?: { root?: string; soft?: boolean; log?: (msg: string) => void }): number
