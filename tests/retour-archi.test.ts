import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { backTarget, openBelow, withoutFlash } from '@/lib/back'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { SKIPPED_TYPES, keepKey, parseKept, restorable, resync, shouldRestore, type Answers, type Kept } from '@/lib/keep-answers'

/**
 * صاحب المشروع، 05/12/2026 (كلام منطوق): «حكينا على مشروعك، ندخل بناء دار … أحسب التقدير … الأشغال الكبرى …
 * ابعث مطلب، قلنا له المدينة، ما عنديش معماري، قلت خلّينا نشوف المعماريين وخدمتهم … كي نحبّ نرجع من غير ما
 * نختار حتّى معماري يخرّجني بالكلّ، ما يرجّعنيش وين كنت … شوف ثبّت في أيّ حاجة كيف من هكا».
 *
 * الرابط كان يحلّ تبويب جديد: فيه الفلاش ما يعرف حتّى صفحة قبلها، فيطلّعو للصفحة الأولى.
 */

const read = (file: string) => readFileSync(file, 'utf8')
// «ابعثلنا» order F (07/12/2026): the page loads, SendView draws the form
const FORM = read('app/[locale]/citoyen/(espace)/demandes/nouvelle/page.tsx') + read('components/espaces/client/SendView.tsx')
const PICKS = read('components/PublicPicks.tsx')
const ARROW = read('components/BackArrow.tsx')
const KEEP = read('components/KeepAnswers.tsx')
const BOARD = read('lib/actions/board.ts')

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? tsxFiles(path) : name.endsWith('.tsx') ? [path] : []
  })
}

describe('من المطلب للمعماريين ورجوع', () => {
  it('«شوف المعماريين وخدمتهم» في نفس التبويب، والفلاش يرجّع للمطلب', () => {
    expect(FORM).not.toContain('target="_blank"')
    expect(FORM.match(/href=\{`\/\$\{locale\}\/architectes`\}/g)).toHaveLength(2)
    // المطلب ← المعماريين ← معماري: ضغطتين وهو في المطلب
    const urls = ['/ar/simulateur?kind=construction', '/ar/citoyen/demandes/nouvelle?travaux=construction&type=villa&area=150', '/ar/architectes', '/ar/partenaires/arc-12']
    expect(backTarget(urls, 3, true)).toBe(2)
    expect(backTarget(urls, 2, true)).toBe(1)
  })

  it('أجوبتو تستنّاه في النموذجين اللي فيهم الرابط (الدار والبناء على البلان)', () => {
    expect(FORM).toContain('<form id="nr-house"')
    expect(FORM).toContain('<KeepAnswers formId="nr-house" />')
    expect(FORM).toContain('<form id="nr-onplan"')
    expect(FORM).toContain('<KeepAnswers formId="nr-onplan" />')
    // المعماري اللي اختارو في صفحتو مختار في النموذج، من أيّ باب
    expect(FORM).toContain('getMyDraft(session.citizenId)')
    expect(FORM.match(/name="architect_id" defaultValue=\{chosenArchitect\}/g)).toHaveLength(2)
    // رجع بـ«اختارو»: من فوق، والرسالة «تسجّل معماري مشروعك» تبان
    expect(FORM).toContain("{sp.ok === 'architect_chosen' && <StepTop step=\"architect_chosen\" />}")
  })

  it('«اختارو معماري مشروعي» جا من مطلب ما تبعثش: يرجّعو للمطلب', () => {
    const urls = ['/ar/citoyen/demandes/nouvelle?travaux=construction&area=150&ok=x', '/ar/architectes', '/ar/partenaires/arc-12']
    expect(openBelow(urls, 2, true, '/citoyen/demandes/nouvelle')).toBe(0)
    expect(withoutFlash(urls[0])).toBe('/ar/citoyen/demandes/nouvelle?travaux=construction&area=150')
    expect(withoutFlash('/ar/architectes?ok=a&type=interieur#x')).toBe('/ar/architectes?type=interieur')
    // مطلب بُعث: سقط، ما يرجعلوش
    const sent = ['/ar/citoyen/demandes/nouvelle?travaux=construction', '/ar/citoyen/demandes/x1?ok=request_deposited', '/ar/architectes', '/ar/partenaires/arc-12']
    expect(openBelow(sent, 3, true, '/citoyen/demandes/nouvelle')).toBeNull()
    // ما جاش من مطلب
    expect(openBelow(['/ar', '/ar/architectes', '/ar/partenaires/arc-12'], 2, true, '/citoyen/demandes/nouvelle')).toBeNull()
    // هو في المطلب نفسو: موش «تحتو»
    expect(openBelow(['/ar', '/ar/citoyen/demandes/nouvelle'], 1, true, '/citoyen/demandes/nouvelle')).toBeNull()
  })

  it('الصفحة تقرا السجلّ في المتصفّح، والخادم يقبل عنوان المطلب وحدو', () => {
    expect(PICKS).toContain("const REQUEST_FORM = '/citoyen/demandes/nouvelle'")
    expect(PICKS).toContain('openBelow(trail.urls, trail.index, true, REQUEST_FORM)')
    expect(PICKS).toContain('<input type="hidden" name="back" value={request ?? back} />')
    // الإجابة على الخادم: مطلب جديد بلغتو، وما فيه لا «//» لا «/» في البقيّة
    const line = BOARD.split('\n').find((l) => l.includes('citoyen/demandes/nouvelle'))
    expect(line).toContain('new RegExp(`^/${locale}/citoyen/demandes/nouvelle([?][A-Za-z0-9=&_.,%+-]*)?$`)')
    const allowed = new RegExp('^/ar/citoyen/demandes/nouvelle([?][A-Za-z0-9=&_.,%+-]*)?$')
    expect(allowed.test('/ar/citoyen/demandes/nouvelle?travaux=construction&type=villa&area=150.5&ville=%D8%B3%D9%88%D8%B3%D8%A9')).toBe(true)
    expect(allowed.test('/ar/citoyen/demandes/nouvelle?next=//evil.example')).toBe(false)
    expect(allowed.test('/ar/citoyen/demandes/nouvelle/../../admin')).toBe(false)
    expect(ar.archi.forRequest).toBe('ترجع لمطلبك، والمعماري هذا مختار فيه.')
    expect(fr.archi.forRequest).toContain('demande')
  })
})

describe('الأجوبة في التبويب: ترجع كيف ما خلّاها', () => {
  const kept: Kept = {
    values: { city: ['سوسة'], has_architect: ['non'], architect_id: [''], budget_amount: ['90000'] },
    defaults: { city: [''], has_architect: [], architect_id: [''], budget_amount: [''] },
    sent: false,
  }

  it('كلّ جواب يرجع، إلّا خانة بدّلها الخادم من بعد (معماري اختارو من صفحتو)', () => {
    expect(restorable(kept, kept.defaults)).toEqual(kept.values)
    const chose = { ...kept.defaults, has_architect: ['non'], architect_id: ['a1'] }
    expect(restorable(kept, chose)).toEqual({ city: ['سوسة'], budget_amount: ['90000'] })
  })

  it('اختار معماري، رجع، ثمّ اختار اللي قبلو: يلقى اختيارو الأخير، موش جوابو القديم', () => {
    // الطريق اللي لقيناه في التجربة (05/12/2026): المرجع يتجدّد في كلّ رجوع
    let entry = kept
    const visit = (server: Answers): Answers => {
      const shown = { ...server, ...restorable(entry, server) }
      entry = resync(entry, server)
      return shown
    }
    const base = { city: [''], has_architect: ['non'], budget_amount: [''] }
    entry = { ...kept, defaults: { ...base, architect_id: ['a0'] } }
    expect(visit({ ...base, architect_id: ['a1'] }).architect_id).toEqual(['a1'])
    expect(visit({ ...base, architect_id: ['a0'] }).architect_id).toEqual(['a0'])
    expect(visit({ ...base, architect_id: ['a0'] }).city).toEqual(['سوسة'])
    expect(entry.sent).toBe(false)
  })

  it('بعد «ابعث» ما يرجعش، إلّا كان الخادم رجّعو بغلطة', () => {
    expect(shouldRestore(kept, false)).toBe(true)
    expect(shouldRestore({ ...kept, sent: true }, false)).toBe(false)
    expect(shouldRestore({ ...kept, sent: true }, true)).toBe(true)
  })

  it('ما يتقبلش كان اللي نكتبوه نحن، وكلمة السرّ والملفّات والمخفيّة ما تتحفظش', () => {
    expect(parseKept(JSON.stringify(kept))).toEqual(kept)
    expect(parseKept(null)).toBeNull()
    expect(parseKept('{')).toBeNull()
    expect(parseKept(JSON.stringify({ values: { a: 'x' }, defaults: {}, sent: false }))).toBeNull()
    expect(SKIPPED_TYPES).toEqual(expect.arrayContaining(['password', 'file', 'hidden']))
    expect(keepKey('nr-house', '/citoyen/demandes/nouvelle?travaux=construction')).toBe('labina-answers:nr-house:/citoyen/demandes/nouvelle?travaux=construction')
    // في التبويب وحدو، والشاشة بلا لغة ولا رسالة
    expect(KEEP).toContain('window.sessionStorage')
    expect(KEEP).not.toContain('localStorage')
    expect(KEEP).not.toContain('fetch(')
    expect(KEEP).toContain('screenOf(window.location.pathname + window.location.search)')
  })
})

describe('«ثبّت في أيّ حاجة كيف من هكا»: تبويب جديد فتحتو صفحة منّا', () => {
  it('الفلاش يسكّرو ويرجّعو للتبويب اللي جا منو؛ وإلّا الصفحة الأمّ كيف قبل', () => {
    expect(ARROW).toContain('window.history.length === 1 && !!window.opener && window.opener.location.origin === window.location.origin')
    expect(ARROW).toContain('window.close()')
    expect(ARROW).toContain('if (!window.closed) router.replace(up)')
  })

  it('كلّ رابط داخلي يحلّ تبويب جديد عندو rel="opener" (وإلّا الفلاش ما يعرفش منين جا)', () => {
    const missing: string[] = []
    for (const file of [...tsxFiles('app'), ...tsxFiles('components')]) {
      const source = read(file)
      for (const tag of source.match(/<Link\b[^>]*>/g) ?? []) {
        if (tag.includes('target="_blank"') && !tag.includes('rel="opener"')) missing.push(`${file}: ${tag}`)
      }
    }
    expect(missing).toEqual([])
    expect(read('components/PhoneDoor.tsx').match(/target="_blank" rel="opener"/g)).toHaveLength(4)
  })
})
