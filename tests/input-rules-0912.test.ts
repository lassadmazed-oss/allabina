import { describe, expect, it } from 'vitest'
import { parseRatio } from '@/lib/estimate-ratios'
import { parseDecimal } from '@/lib/format'
import { CODE_PATTERN, slugify } from '@/lib/form'
import { AMOUNT_RULE, CODE_RULE, NAME_FR_RULE, POSITIVE_RULE, RATIO_RULE, WORK_ITEM_CODE_RULE } from '@/lib/input-rules'
import { WORK_ITEM_CODE } from '@/lib/work-items'

/**
 * The browser rules say yes exactly where the server says yes (manager 09/12, catalogue sweep finding 2): a rule that is
 * stricter would block an entry the server takes; one that is looser would let a refusal through. Every string of up to
 * 4 signs from a mixed alphabet, then random longer ones, against the server's own parser. A browser compiles a `pattern`
 * with the `v` flag (older ones `u`): both must compile and agree.
 */

const as = (rule: string, flag: 'u' | 'v') => new RegExp(`^(?:${rule})$`, flag)

function* strings(alphabet: readonly string[], max: number): Generator<string> {
  let layer = ['']
  for (let n = 1; n <= max; n++) {
    const next: string[] = []
    for (const s of layer) for (const c of alphabet) next.push(s + c)
    yield* next
    layer = next
  }
}

/** a fixed seed: the same strings every run */
function random(alphabet: readonly string[], count: number, seed = 7): string[] {
  let x = seed
  const rnd = () => (x = (x * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
  return Array.from({ length: count }, () =>
    Array.from({ length: 5 + Math.floor(rnd() * 5) }, () => alphabet[Math.floor(rnd() * alphabet.length)]).join(''),
  )
}

const NUMBER_SIGNS = ['0', '1', '7', '٠', '٣', '۰', '۵', ',', '.', '٫', ' ', ' ', 'a', '-'] as const
/** the browser never checks an empty box against its pattern: `required` does that */
const samples = (alphabet: readonly string[]) => [...strings(alphabet, 4), ...random(alphabet, 4000)].filter((s) => s !== '')

function agree(rule: string, server: (s: string) => boolean, alphabet: readonly string[]) {
  for (const flag of ['v', 'u'] as const) {
    const re = as(rule, flag)
    const wrong = samples(alphabet).filter((s) => re.test(s) !== server(s))
    expect(wrong.slice(0, 5), `${flag}: ${wrong.length} strings disagree`).toEqual([])
  }
}

describe('the number rules match the server parsers', () => {
  it('AMOUNT_RULE = parseDecimal reads it (zero included)', () => {
    agree(AMOUNT_RULE, (s) => parseDecimal(s) !== null, NUMBER_SIGNS)
  })

  it('POSITIVE_RULE = parseDecimal reads it and it is above zero', () => {
    agree(
      POSITIVE_RULE,
      (s) => {
        const n = parseDecimal(s)
        return n !== null && n > 0
      },
      NUMBER_SIGNS,
    )
  })

  it('RATIO_RULE = parseRatio reads it (Latin digits only, as the server); its ceiling stays on the server', () => {
    const aboveCeiling = (s: string) => {
      const v = s.replace(/\s/g, '').replace(',', '.')
      return /^\d+(\.\d+)?$/.test(v) && Number(v) > 100_000
    }
    agree(RATIO_RULE, (s) => s.trim() !== '' && (parseRatio(s) !== 'bad' || aboveCeiling(s)), ['0', '1', '9', '٣', ',', '.', ' ', 'x'])
  })

  it('the everyday entries', () => {
    const positive = as(POSITIVE_RULE, 'v')
    for (const ok of ['29,500', '4 350', '٢٧٫٥', '0,5', '80', ' 120 ']) expect(positive.test(ok), ok).toBe(true)
    for (const bad of ['0', '0,000', '-5', '1.250,500', '12a', ',5', '5,']) expect(positive.test(bad), bad).toBe(false)
  })
})

describe('the code rules match the server patterns', () => {
  it('CODE_RULE = CODE_PATTERN', () => {
    agree(CODE_RULE, (s) => CODE_PATTERN.test(s), ['a', 'z', '0', '9', '-', 'A', ' ', '_'])
  })

  it('NAME_FR_RULE = slugify makes a code of it (French letters and digits yes; Arabic, ß, ø alone no)', () => {
    agree(NAME_FR_RULE, (s) => slugify(s) !== '', ['a', 'Z', 'é', 'Ç', 'œ', 'Æ', 'ÿ', '3', 'ع', ' ', '-', "'", 'ß', 'ø'])
  })

  it('WORK_ITEM_CODE_RULE = WORK_ITEM_CODE', () => {
    agree(WORK_ITEM_CODE_RULE, (s) => WORK_ITEM_CODE.test(s), ['a', 'Z', '7', '.', '-', ' ', '_'])
  })
})
