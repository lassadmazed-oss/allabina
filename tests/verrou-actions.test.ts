import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(path, 'utf8')

/**
 * «ساعات يقلّي عملتها من قبل» (صاحب المشروع 09/12/2026): «حفظ» كان يرجع يتضغط قبل ما توصل الصفحة الجديدة
 * (400 ms بعد أوّل سطر من الجواب، ولّا بعد 12 ثانية)، فيعاود يضغط والقاعدة تقول «تقرّر من قبل».
 */
describe('«حفظ» مقفول حتّى يجي الجواب كامل', () => {
  const NAV = read('components/NavProgress.tsx')

  it('النموذج الكلّ يتقفل: كلّ أزرارو (واللي برّاه بـform=)، وضغطة ثانية ولّا Entrée تتوقف قبل React', () => {
    expect(NAV).toContain('function submitButtons(form: HTMLFormElement): HTMLElement[] {')
    expect(NAV).toContain('button[form="${CSS.escape(form.id)}"]')
    expect(NAV).toContain('for (const button of submitButtons(form)) button.setAttribute(\'data-pending\', \'true\')')
    expect(NAV).toContain("window.addEventListener('submit', onSubmitGuard, true)")
    expect(NAV).toMatch(/if \(!form\?\.dataset\.busy\) return\s+event\.preventDefault\(\)\s+event\.stopImmediatePropagation\(\)/)
  })

  it('يتحلّ كي يتقرا الجواب كامل، ولّا تتبدّل الصفحة — موش بعد 12 ثانية', () => {
    expect(NAV).toContain('return response.clone().arrayBuffer()')
    expect(NAV).toContain("redirect = response.headers.has('x-action-redirect')")
    expect(NAV).toContain('if (inflight === 0) window.setTimeout(unlock, redirect ? REDIRECT_WAIT_MS : 0)')
    expect(NAV).toMatch(/where\.current = now\s+finish\(\)\s+unlock\(\)/)
    // finish (الخيط، 12 ثانية أقصى حدّ) ما يحلّش النموذج
    const finish = NAV.slice(NAV.indexOf('const finish = () => {'), NAV.indexOf('useEffect(() => {'))
    expect(finish).not.toContain('unlock()')
    expect(NAV).toContain('const LOCK_MAX_MS = 90_000')
  })

  it('الصفحة الجديدة تبان كي يوصل الجواب: finish() موش وراء مؤقّت (22/12/2026، كانت 400 ms ضايعة في كلّ مصادقة)', () => {
    expect(NAV).toMatch(/inflight = Math\.max\(0, inflight - 1\)\s+(\/\/[^\n]*\s+)*finish\(\)\s+window\.setTimeout\(\(\) => \{/)
  })

  it('عملية من المتصفّح برك (ما تمشيش للخادم) ما تقعدش مقفولة', () => {
    expect(NAV).toContain('const LOCAL_ACTION_MS = 1_500')
    expect(NAV).toMatch(/if \(inflight === 0\) unlock\(\)\s+\}, LOCAL_ACTION_MS\)/)
  })
})
