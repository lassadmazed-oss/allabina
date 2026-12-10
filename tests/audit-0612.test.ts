import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PENDING_MAX_AGE_MS, stalePendingNames } from '@/lib/files'
import { FAIL_CLOSED_FORMS, FORM_LIMITS, slotOnError, type LimitedForm } from '@/lib/form-limit-rules'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { retryOnPgrst303 } from '@/lib/retry-fetch'

const read = (p: string) => readFileSync(p, 'utf8')

/**
 * أوديت 06/12/2026 — نشرة الإصلاح (صاحب المشروع: «إيه، حضّرها»):
 *   · pending/ يتنظّف كلّ نهار (الملفّات الكبار اللي ما تكمّلتش)
 *   · PGRST303: محاولة ثانية وحدة
 *   · الفورمات اللي تبعث إيميل تتسكّر كي العدّ يطيح
 *   · البنوك والخريطة ما يبانوش قبل ما يكون عندهم معطيات
 *   · الغلطات في النصوص، الأداء في «كيفاش نخلّص؟»، نقاط الكاروسيل، رابط المعماري
 * (/.git/… للـ404 الصغيرة: tests/bots-404.test.ts وtests/app-shell.test.ts)
 */

describe('pending/: الملفّات اللي ما تكمّلتش تتنحّى بعد نهار', () => {
  const now = new Date('2026-12-06T07:00:00Z')
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString()

  it('أكثر من 24 ساعة ← تتنحّى؛ أقلّ ← تقعد (رفع جاري)', () => {
    const names = stalePendingNames(
      [
        { name: 'old.glb', id: 'a', created_at: ago(PENDING_MAX_AGE_MS + 60_000) },
        { name: 'fresh.glb', id: 'b', created_at: ago(60 * 60 * 1000) },
        { name: 'edge.xlsx', id: 'c', created_at: ago(PENDING_MAX_AGE_MS) },
      ],
      now,
    )
    expect(names).toEqual(['old.glb'])
  })

  it('الدوسي (id فارغ) ولّا بلا تاريخ: ما يتمسّش', () => {
    expect(stalePendingNames([{ name: 'sub', id: null, created_at: null }, { name: 'x', id: 'x', created_at: null }], now)).toEqual([])
  })

  it('التنظيف في الكرون اليومي، في الدوسيين، بدفعات', () => {
    const large = read('lib/large-files.ts')
    expect(large).toContain('export async function sweepPendingUploads(')
    expect(large).toContain("store.list('pending'")
    expect(large).toContain('stalePendingNames(')
    const cron = read('app/api/cron/emails/route.ts')
    expect(cron).toContain('sweepPendingUploads()')
  })
})

describe('PGRST303: محاولة ثانية وحدة', () => {
  afterEach(() => vi.restoreAllMocks())
  const reply = (status: number, body: string) => new Response(body, { status })
  const REST = 'https://x.supabase.co/rest/v1/partners?select=*'

  it('401 فيه PGRST303 على /rest/v1/ ← يعاود مرّة، ويرجع الجواب الثاني', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const base = vi.fn().mockResolvedValueOnce(reply(401, '{"code":"PGRST303","message":"JWT claims"}')).mockResolvedValueOnce(reply(200, '[]'))
    const res = await retryOnPgrst303(base, 0)(REST)
    expect(base).toHaveBeenCalledTimes(2)
    expect(res.status).toBe(200)
  })

  it('مرّة وحدة برك: كان الثاني زادة PGRST303 يرجع كيف ما هو', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const base = vi.fn().mockImplementation(async () => reply(401, '{"code":"PGRST303"}'))
    const res = await retryOnPgrst303(base, 0)(REST)
    expect(base).toHaveBeenCalledTimes(2)
    expect(res.status).toBe(401)
  })

  it('401 آخر، auth/storage، ولّا 200: ما يعاودش، والجسم يقعد يتقرا', async () => {
    for (const [url, res] of [
      [REST, reply(401, '{"code":"42501"}')],
      ['https://x.supabase.co/auth/v1/user', reply(401, 'PGRST303')],
      ['https://x.supabase.co/storage/v1/object/a', reply(401, 'PGRST303')],
      [REST, reply(200, 'PGRST303')],
    ] as const) {
      const base = vi.fn().mockResolvedValue(res)
      const out = await retryOnPgrst303(base, 0)(url)
      expect(base, url).toHaveBeenCalledTimes(1)
      expect(await out.text()).toBeTruthy()
    }
  })

  it('عميل الخادم (sb) يستعملها', () => {
    const src = read('lib/supabase.ts')
    expect(src).toContain('global: { fetch: retryOnPgrst303() }')
  })
})

describe('الفورمات اللي تبعث إيميل تتسكّر كي العدّ يطيح', () => {
  it('الخمسة اللي تبعث إيميل ← busy؛ الباقي ← ok', () => {
    expect([...FAIL_CLOSED_FORMS].sort()).toEqual(['partner_confirm', 'partner_lead', 'partner_signup', 'password_reset', 'quote_request'])
    for (const form of Object.keys(FORM_LIMITS) as LimitedForm[]) {
      expect(slotOnError(form), form).toBe(FAIL_CLOSED_FORMS.has(form) ? 'busy' : 'ok')
    }
    expect(slotOnError('login_ip')).toBe('ok')
    expect(slotOnError('citizen_signup')).toBe('ok')
  })

  it('takeFormSlot يرجع slotOnError في الخطأ وفي الـcatch', () => {
    const src = read('lib/form-limits.ts')
    expect(src).toContain('error ? slotOnError(form) : slotAnswer(data)')
    expect(src).toMatch(/catch[^}]*return slotOnError\(form\)/)
  })
})

describe('البنوك: الكلام عليهم يبان كي يمضي أوّل بنك', () => {
  it('publicHasBanks من الدليل المخبّي، ويوصل للرئيسية، «لبنة بلبنة»، السيمولاتور وملفّ الحريف', () => {
    expect(read('lib/public-cache.ts')).toContain("(await publicDirectory('banque', undefined, undefined)).length > 0")
    // الصفحة الأولى ما عادش تحكي على البنوك (07/12/2026): «شركاؤنا» كلام التصميم «معماريين، مزوّدين وصنايعية»، والشريط
    // القديم («…وبنوك» كي يكون فمّا بنك) تلمّ فيه — فما تحتاجش publicHasBanks
    for (const dict of [ar, fr]) expect(Object.values(dict.v4public.home).join(' ')).not.toMatch(/بنك|بنوك|banque/i)
    expect(read('app/[locale]/page.tsx')).not.toContain('publicHasBanks')
    for (const page of ['app/[locale]/brique-par-brique/page.tsx', 'app/[locale]/simulateur/simulateur-view.tsx']) {
      expect(read(page), page).toContain('publicHasBanks()')
    }
    // فضاء الحريف: من القاعدة مباشرة (موش من حافظة الواجهة)
    expect(read('app/[locale]/citoyen/(espace)/projet/page.tsx')).toContain("getDirectory({ trade: 'banque' }).then((banks) => banks.length > 0)")
    expect(read('components/HomeDesk.tsx')).toContain('hasBanks ? t.partners.lede : t.partners.ledeNoBanks')
    // «لبنة بلبنة» بالتصميم (07/12/2026): ناس كلّ لبنة وبطاقات «شكون معاك» من lib/ds/brique-design.ts
    expect(read('lib/ds/brique-design.ts')).toContain("opts.hasBanks || w !== 'banque'")
    expect(read('components/ds/brique/BriqueProgram.tsx')).toContain('{hasBanks && plan.monthsToKey > 0 && (')
    // التمويل بالتصميم الجديد (07/12/2026): «بنوك شريكة… اختر البنك» كي فمّا بنك برك، وإلّا كلام التصميم «في الطريق»
    const fn = read('app/[locale]/financement/page.tsx')
    expect(fn).toContain('const has = banks.length > 0')
    expect(fn).toMatch(/\{has\s*\?\s*b\.lede\s*:/)
  })

  it('النصوص بلا بنوك ما فيهاش «بنوك» ولا «banques»', () => {
    for (const text of [ar.partners.ledeNoBanks, ar.shuraka.ledeNoBanks, ar.shuraka.ledeNoBanksNoMap]) expect(text).not.toMatch(/بنو?ك/)
    for (const text of [fr.partners.ledeNoBanks, fr.shuraka.ledeNoBanks, fr.shuraka.ledeNoBanksNoMap]) expect(text).not.toMatch(/banque/i)
  })
})

describe('«شركاء اللّبنة»: المجموعة الفارغة والخريطة الفارغة ما يبانوش', () => {
  const view = read('app/[locale]/partenaires/partenaires-view.tsx')
  // الحركة في المتصفّح (التصميم الجديد، 07/12/2026): التبويبات والخريطة وأزرار العرض في PartnersDirectory
  const dir = read('components/ds/partenaires/PartnersDirectory.tsx')
  it('المجموعات اللي فيها شركاء برك (والمختارة)، والخريطة وأزرار العرض كي فمّا دبّوس', () => {
    expect(view).toContain('PARTNER_GROUPS.filter((g) => g === group || everyone.some((x) => groupOf(x.trade) === g))')
    expect(view).toContain('groups={groupsShown}')
    expect(dir).toContain("{['', ...groups].map((g) => (")
    expect(view).toContain('const anyPin = everyone.some((x) => x.lat !== null && x.lng !== null)')
    expect(view).toContain('anyPin={anyPin}')
    expect(dir).toMatch(/\{anyPin && \(\s*<fieldset className="ds-pp-layout">/)
    expect(dir).toMatch(/\{anyPin && layout !== 'grid' && \(\s*<section id="partners-map"/)
    expect(view).toContain('anyPin ? s.summary : s.summaryNoMap')
  })
  it('بلا خريطة: النصّ ما يحكيش على الخريطة', () => {
    for (const text of [ar.shuraka.ledeNoMap, ar.shuraka.ledeNoBanksNoMap, ar.shuraka.summaryNoMap]) expect(text).not.toContain('خريطة')
    for (const text of [fr.shuraka.ledeNoMap, fr.shuraka.ledeNoBanksNoMap, fr.shuraka.summaryNoMap]) expect(text).not.toContain('carte')
  })
  it('فرز ما لقى شيء ← «حتّى شيء يوافق»؛ مجموعة فارغة ← «ما ثمّ شركاء بعد»', () => {
    // الفرز ما لقى شيء ← نصّ التصميم «ما لقينا حتى شريك هنا» مع «نحّي الفلاتر»؛ الدليل فارغ ← «ما ثمّ شركاء بعد»
    expect(dir).toContain('{total === 0 ? w.emptyDirectory : w.emptyTitle}')
    expect(view).toContain('emptyDirectory: p.empty,')
  })
  it('مرحلة وحدة: «المرحلة» موش «المراحل»', () => {
    // صفحة الشريك = partenaire.html (07/12/2026): «تبان في المرحلة» / «تبان في المراحل»؛ المعماري: «المرحلة» / «المراحل»
    expect(read('components/ds/partenaire/PartnerDs.tsx')).toContain("stageIds.length > 1 ? L('تبان في المراحل', 'Présent aux étapes') : L('تبان في المرحلة', 'Présent à l’étape')")
    expect(read('components/ds/architecte/ArchitectDs.tsx')).toContain("stageIds.length === 1 ? L('المرحلة ', 'étape ') : L('المراحل ', 'étapes ')")
    expect(ar.shuraka.stagesLinkOne).toMatch(/المرحلة$/)
    expect(fr.shuraka.stagesLinkOne).toMatch(/étape$/)
  })
})

describe('النصوص', () => {
  it('«ستّ مراحل» (موش «ستّة مراحل»)', () => {
    expect(read('lib/i18n/ar.ts')).not.toContain('ستّة مراحل')
    expect(read('lib/i18n/ar.ts')).toContain('ستّ مراحل')
  })
  it('السيمولاتور: الأداء يتقال مرّة (HT ولّا TTC حسب الإعداد)، والملاحظة ما تناقضوش', () => {
    const sim = read('app/[locale]/simulateur/simulateur-view.tsx')
    expect(sim).toContain("config.settings.tax_mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt")
    expect(ar.sim.includedTaxNote).not.toMatch(/دون أداء|الأداء/)
    expect(fr.sim.includedTaxNote).not.toMatch(/hors taxes|TVA/)
  })
  it('«نسيت كلمة السرّ»: الرمز بالإيميل ولّا بالتليفون', () => {
    expect(ar.site.howForgotBody).toContain('إيميلك')
    expect(fr.site.howForgotBody).toContain('e-mail')
  })
  it('عنوان «لبنة بلبنة» بالفرنسية أقصر من 60 حرف', () => {
    expect(fr.lbina.title.length).toBeLessThanOrEqual(60)
  })
})

describe('الصغار', () => {
  it('خطوط الكاروسيل 24 بيكسل في الطول على الأقلّ', () => {
    // speed 10/12/2026: StoryShow's rules moved to styles/v4/story-legacy.css
    expect(read('styles/v4/story-legacy.css')).toMatch(/\.story-bar \{[^}]*min-height: 1\.5rem;/)
  })
  it('رابط تصويرة المعماري عندو اسم حتّى كي ما فمّاش تصويرة', () => {
    // architectes.html (07/12/2026): التصويرة موش رابط؛ عندها وصفها، وبلاها الحرف الأوّل وجملة، والروابط تحت بكلامها
    const view = read('app/[locale]/architectes/architectes-view.tsx')
    expect(view).toContain("alt={L(`من خدمة ${name}`, `Un travail de ${name}`)}")
    expect(view).toContain("<small>{L('ما زال ما نزّلش تصاميمو', 'Pas encore de conceptions')}</small>")
    expect(view).toContain("{L('شوف صفحتو', 'Voir sa page')}")
  })
})
