import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * «رقم الهاتف» (Saif، 17/12/2026: «النمرة التليفون بدّلها رقم الهاتف»): حتّى «نمرة» ولا «نومرو» في الكلام اللي يتقرا
 * في الموقع. «نمرتك» ← «رقمك»، «نمرة تليفونك» ← «رقم هاتفك»، والتذكير يتبع: «الرقم فيه 8 أرقام»، «الرقم الجديد».
 * كلمة «تليفون» كي تعني الجهاز («بالتليفون»، «على نفس التليفون») تقعد. التعاليق في الكود (نقل كلام صاحب المشروع) تقعد.
 */
const read = (p: string) => readFileSync(p, 'utf8')
const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? sources(path) : /\.(ts|tsx)$/.test(name) ? [path.replace(/\\/g, '/')] : []
  })
const COMMENT = /^\s*(\/\/|\*|\/\*|\{\/\*)/

describe('«رقم الهاتف»', () => {
  it('حتّى «نمرة» ولا «نومرو» في الكلام اللي يتقرا', () => {
    const hits = [...sources('app'), ...sources('components'), ...sources('lib')].flatMap((f) =>
      read(f)
        .split('\n')
        .map((line, i) => [line, i + 1] as const)
        .filter(([line]) => !COMMENT.test(line) && /نمرة|نومرو|نمرت|رقم[  ]?(ال)?(تليفون|تلفون)/.test(line))
        .map(([, n]) => `${f}:${n}`),
    )
    expect(hits).toEqual([])
  })

  it('العناوين والأخطاء بالمذكّر', () => {
    const settings = read('lib/i18n/v4/settings.ts')
    expect(settings).toContain("title: 'رقم الهاتف'")
    expect(settings).toContain("fresh: 'الرقم الجديد'")
    expect(settings).toContain("phone_invalid: 'الرقم فيه 8 أرقام، كيما 20 123 456.'")
    expect(settings).toContain("phone_taken: 'الرقم هذا مستعمل في حساب آخر. كلّمنا كان هو متاعك.'")
    expect(read('components/ds/auth/LoginViews.tsx')).toContain("phone: L('رقم الهاتف', 'Numéro de téléphone')")
    expect(read('components/ds/auth/AuthRuntime.tsx')).toContain("telBad: 'الرقم فيه 8 أرقام، كيما 20 123 456.'")
    expect(read('components/ds/packs/perks.ts')).toContain("L('رقم هاتفك ظاهر في صفحتك'")
  })
})
