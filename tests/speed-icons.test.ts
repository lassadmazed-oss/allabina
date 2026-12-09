import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * Speed (manager 10/12/2026, page-weight #5): the 3D icons listed four files (64, 128, 192, 256) even when shown at 16–35
 * px, where even a 3× screen needs the 128 file at most (and the browser already picked it). Small icons now list 64 and
 * 128 only: shorter HTML and RSC payload (about 7 KB raw on the home), the same files downloaded, the same look.
 */
const LIGHT = readFileSync('components/ds/light.tsx', 'utf8')
const IC3D = LIGHT.slice(LIGHT.indexOf('export function Ic3d('), LIGHT.indexOf('\n}\n', LIGHT.indexOf('export function Ic3d(')))

describe('Ic3d: small icons list 64 and 128 only', () => {
  it('35 px or less: src the 128 file, srcSet 64w + 128w', () => {
    expect(IC3D).toContain('const small = size <= 35')
    expect(IC3D).toContain('src={small ? `${base}-128.webp` : `${base}.webp`}')
    expect(IC3D).toContain('srcSet={small ? `${base}-64.webp 64w, ${base}-128.webp 128w` : `${base}-64.webp 64w, ${base}-128.webp 128w, ${base}-192.webp 192w, ${base}.webp 256w`}')
  })

  it('the rest stays as it was: four files, the same sizes and loading', () => {
    expect(IC3D).toContain('width={256}\n      height={256}')
    expect(IC3D).toContain("loading={eager ? 'eager' : 'lazy'}")
    expect(IC3D).toContain('sizes={eager ? `${size}px` : `auto, ${size}px`}')
  })
})
