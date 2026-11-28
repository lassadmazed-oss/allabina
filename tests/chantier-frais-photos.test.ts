import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MAX_BATCH_BYTES, PHOTO_STEPS, batchBytes } from '@/lib/photo-shrink'

/**
 * تقرير اليوم من الآيفون (28/11/2026، صاحب المشروع: «الصور ما ترفعش، زدناها مصاريف أخرى ما خذاهمش»).
 *   1. حارس الحجم العامّ كان يجمع حجم الصور قبل ما تتصغّر، يعلّم الخانة غالطة، والمتصفّح يمنع الزرّ: ولا صورة
 *      خرجت من الهاتف. الخانات اللي تصغّر ولّا ترفع وحدها (data-own-size) ما يحسبهاش.
 *   2. الصور تتصغّر وحدة بوحدة، والرفعة ما تتبعثش كان فاتت سقف الاستضافة (shrinkBatch).
 *   3. «كمّل» في الخدّامة والمصاريف زرّ في نفس النموذج: يسجّل المكتوب قبل ما يعدّي، وفارغ يعدّي برك.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const GUARD = read('components/UploadLimit.tsx')
const SHRINK = read('lib/photo-shrink.ts')
const ACTIONS = read('lib/actions/sites.ts')
const REPORT = read('app/[locale]/admin/chantiers/[id]/rapport/[date]/page.tsx')
const DAY = read('components/SiteDay.tsx')
const slice = (src: string, from: string, to?: string) => src.slice(src.indexOf(from), to ? src.indexOf(to, src.indexOf(from) + from.length) : undefined)

describe('1. حارس الحجم ما يمنعش الخانات اللي تصغّر وحدها', () => {
  it('الخانة data-own-size تتنظّف وما تتحسبش في المجموع', () => {
    expect(GUARD).toContain("export const OWN_SIZE_ATTRIBUTE = 'data-own-size'")
    const check = slice(GUARD, 'const check = ', 'document.addEventListener')
    expect(check.indexOf('input.hasAttribute(OWN_SIZE_ATTRIBUTE)')).toBeLessThan(check.indexOf('reportValidity'))
    expect(check).toContain("input.setCustomValidity('')")
    expect(check).toContain('.filter((el) => !el.hasAttribute(OWN_SIZE_ATTRIBUTE))')
  })
  it('كلّ خانة تصغّر ولّا ترفع وحدها معلّمة', () => {
    for (const [file, n] of [
      ['components/SitePhotoInput.tsx', 1],
      ['components/StoryPhotoInput.tsx', 2],
      ['components/DeliveryNoteInput.tsx', 1],
      ['components/StoryVideoInput.tsx', 1],
      ['components/FinalVideoInput.tsx', 1],
    ] as const) {
      const src = read(file)
      expect(src.match(/type="file"\s+data-own-size=""/g)?.length, file).toBe(n)
    }
  })
})

describe('2. التصغير وحدة بوحدة، ورفعة تحت السقف', () => {
  it('shrinkBatch يصغّر صورة بصورة (موش Promise.all)، يقسم على رفعات تحت السقف، وnull كان صورة وحدها فاتتو', () => {
    const batch = slice(SHRINK, 'export async function shrinkBatch(')
    expect(batch).toContain('small = await shrink(file, side, quality)')
    expect(batch).toContain('if (small.size > MAX_BATCH_BYTES) return null')
    expect(batch).toContain('if (current.length > 0 && size + small.size > MAX_BATCH_BYTES) {')
    expect(batch).toContain('Promise<File[][] | null>')
    expect(SHRINK).not.toMatch(/Promise\.all/)
    // اللوحة تتفرّغ بعد كلّ صورة
    expect(SHRINK).toContain('canvas.width = 0')
  })
  it('المقاسات تصغر، والسقف تحت حدّ الاستضافة (4,5 ميغا)', () => {
    expect(PHOTO_STEPS.map(([side]) => side)).toEqual([1600, 1280, 1024])
    expect(MAX_BATCH_BYTES).toBeLessThan(4_500_000)
    expect(batchBytes([new File(['ab'], 'a.jpg'), new File(['cde'], 'b.jpg')])).toBe(5)
  })
  it('الخانات الثلاث تستعمل shrinkBatch، وما تبعثش رفعة ما دخلتش', () => {
    for (const file of ['components/SitePhotoInput.tsx', 'components/StoryPhotoInput.tsx', 'components/DeliveryNoteInput.tsx']) {
      const src = read(file)
      expect(src, file).toContain('await shrinkBatch(batch')
      expect(src, file).toContain('for (const part of parts) {')
      expect(src, file).toContain('setError(errors.file_too_big ?? errors.generic)')
      expect(src, file).not.toMatch(/Promise\.all\(batch\.map/)
    }
  })
})

describe('3. «كمّل» يسجّل المكتوب قبل ما يعدّي', () => {
  it('المصاريف: «كمّل» زرّ في نفس النموذج، والمبلغ الغالط يتوقّف في الهاتف', () => {
    expect(REPORT).toContain('id="cost-form"')
    expect(REPORT).toContain('id="cost-next" type="submit" form="cost-form" name="then" value="next" formNoValidate')
    expect(REPORT).toMatch(/id="cost-amount" name="amount" required inputMode="decimal" dir="ltr" pattern="[^"]+" title=\{t\.err\.amount_invalid\}/)
  })
  it('الخدّامة: نفس الشي', () => {
    expect(DAY).toContain('id="crew-next" type="submit" form="worker-form" name="then" value="next" formNoValidate')
  })
  it('العمليتين: فارغ ← الخطوة الجاية بلا حفظ؛ فيه حاجة ← تتسجّل والرسالة فوق الخطوة الجاية', () => {
    const cost = slice(ACTIONS, 'export async function addReportCostAction(', 'export async function removeReportCostAction(')
    expect(cost).toContain("const next = reportPage(locale, projectId, date, nextStep('frais', access))")
    expect(cost).toContain("if (thenNext(form) && label === '' && amountRaw === '' && str(form, 'payee') === '') redirect(next)")
    expect(cost).toContain("redirect(withFlash(thenNext(form) ? next : page, 'ok', 'cost_added'))")
    // الفحص قبل الحفظ: «كمّل» بمبلغ غالط يقعد في خطوتو
    expect(cost.indexOf("redirect(withFlash(page, 'err', 'amount_invalid'))")).toBeLessThan(cost.indexOf(".from('site_report_costs').insert("))

    const worker = slice(ACTIONS, 'export async function addReportWorkerAction(', 'export async function copyLastCrewAction(')
    expect(worker).toContain("const next = reportPage(locale, projectId, date, nextStep('equipe', access))")
    expect(worker).toContain("if (thenNext(form) && name === '') redirect(next)")
    expect(worker).toContain("redirect(withFlash(thenNext(form) ? next : page, 'ok', 'worker_added'))")
    expect(ACTIONS).toContain("const thenNext = (form: FormData): boolean => str(form, 'then') === 'next'")
  })
})
