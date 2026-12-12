import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DOORS, doorOf } from '@/lib/admin-doors'
import {
  DECK_PRICES,
  DECK_SLIDES,
  adminRoleOf,
  barStates,
  cellOf,
  deckFor,
  deckHref,
  deckPdf,
  fileBarIndex,
  handoverOpen,
  matrixOrder,
  payShortfall,
  pitchMessage,
  pitchSteps,
  requestBarIndex,
  reserveLines,
  stageOf,
  storyQuality,
  storySteps,
} from '@/lib/esp-admin'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { storyReady } from '@/lib/sites'

/**
 * باك-أوفيس الإدارة كيما «استوديو التصميم» (public/pitch/design-proposal.html، A1–A7، 07/12/2026): «مش التصميم برك،
 * التنظيم والوظائف وكيفاش تخدم». الأبواب الخمسة، «اليوم»، والمسارات الجديدة.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const ADMIN = 'app/[locale]/admin'
const has = (...codes: string[]) => (p: string) => codes.includes(p)

describe('الأبواب الستّة', () => {
  // «الفريق» (Saif، 12/12/2026: «add another box for the company team»): باب سادس بعد المالية
  it('ستّة بالضبط وبالترتيب، وأساميهم كيما الماكيت + «الفريق»', () => {
    expect([...DOORS]).toEqual(['today', 'files', 'sites', 'partners', 'finance', 'team'])
    const ar = espAdmin('ar').doors
    expect(DOORS.map((d) => ar[d])).toEqual(['اليوم', 'الحرفاء والديفي', 'الورشات', 'الشركاء والعرض', 'المالية والباقات', 'الفريق'])
    // على الهاتف كلمة وحدة كي ما يتقصّش الاسم
    expect(DOORS.map((d) => espAdmin('ar').doorsShort[d])).toEqual(['اليوم', 'الحرفاء', 'الورشات', 'الشركاء', 'المالية', 'الفريق'])
  })

  it('كلّ صفحة في بابها: الشركاء والعرض باب وحدو، والباكات والإشهار تحت المالية، والفريق باب وحدو', () => {
    expect(doorOf('/ar/admin')).toBe('today')
    expect(doorOf('/ar/admin/projets/x')).toBe('files')
    expect(doorOf('/ar/admin/chantiers/x/khlas')).toBe('sites')
    expect(doorOf('/ar/admin/prospection/PRS-0001')).toBe('partners')
    for (const seg of ['finances', 'packs', 'publicite', 'factures', 'emails', 'sms']) expect(doorOf(`/fr/admin/${seg}`), seg).toBe('finance')
    for (const seg of ['equipe', 'utilisateurs', 'journal']) expect(doorOf(`/fr/admin/${seg}`), seg).toBe('team')
  })
})

describe('A1 · «اليوم»', () => {
  const page = read(`${ADMIN}/page.tsx`)

  it('الجملة حسب الدور: المدير · الكوميرسيال · رئيس الحضيرة', () => {
    expect(adminRoleOf(has('users.manage'))).toBe('director')
    expect(adminRoleOf(has('suppliers.read', 'suppliers.followup'))).toBe('commercial')
    expect(adminRoleOf(has('sites.work', 'sites.pay'))).toBe('chief')
    // merge with V4 (08/12/2026): «اليوم» is V4's one list (order F: no hello, no banner on top), so the role sentence
    // (today-next) is not shown; the role rule stays for whoever needs it
  })

  it('ثلاث عدّادات برك، ثمّ جدول مهام اليوم (سطر = زرّ)', () => {
    // merge with V4 (08/12/2026): the three counters are kept as V4 tiles, under V4's one list (the fold of Now.tsx)
    expect(page).toContain('<div id="today-kpis">')
    for (const label of ['label={o.files}', 'label={o.sites}', 'label={o.partners}']) expect(page).toContain(label)
    const now = read('components/admin/today/Now.tsx')
    expect(now.indexOf('id="today-list"')).toBeLessThan(now.indexOf('id="today-numbers"'))
    const queue = read('lib/today-queue.ts')
    // خلاص السبت والشركاء سطور في نفس الجدول
    expect(queue).toContain('`pay-${')
    expect(queue).toContain('/khlas')
    expect(queue).toContain('/pack')
  })
})

describe('A2 · بطاقة الشريك والعرض', () => {
  // merge with V4 (08/12/2026): the prospect's page is V4's partner file (one file for the CRM card and the account)
  expect(read(`${ADMIN}/prospection/[ref]/page.tsx`)).toContain('<PartnerFile ')
  const page = read('components/admin/areas/partners/PartnerFile.tsx')

  it('خمس خطوات، والأولى اللي ما تمّتش «توّا»', () => {
    const base = { status: 'new', offered_pack: null, reached: false, invited: false, linked: false, activated: false }
    expect(pitchSteps(base)).toEqual({ stage: 'now', pack: 'later', contacts: 'later', invite: 'later', activation: 'later' })
    expect(pitchSteps({ ...base, status: 'contacted', offered_pack: 'pro', reached: true })).toEqual({ stage: 'done', pack: 'done', contacts: 'done', invite: 'now', activation: 'later' })
    expect(pitchSteps({ ...base, status: 'active', offered_pack: 'pro', reached: true })).toEqual({ stage: 'done', pack: 'done', contacts: 'done', invite: 'done', activation: 'done' })
    // the file shows V4's five-step strip (candidate → contacted → shown → paying → live), «shown» = offered_pack
    expect(page).toContain('<Steps steps={steps}')
  })

  it('زرّ واحد يحلّ العرض، والـPDF، ورابط واتساب جاهز — المنصّة ما تبعث شيء وحدها', () => {
    expect(deckFor('architecte')).toBe('architectes')
    expect(deckFor('quincaillerie')).toBe('fournisseurs')
    for (const deck of ['fournisseurs', 'architectes', 'client'] as const)
      for (const locale of ['ar', 'fr'] as const) {
        expect(existsSync(`public${deckHref(deck, locale)}`), deckHref(deck, locale)).toBe(true)
        expect(existsSync(`public${deckPdf(deck, locale)}`), deckPdf(deck, locale)).toBe(true)
      }
    expect(page).toContain('id="prospect-pitch"')
    expect(page).toContain('https://wa.me/${invite.wa}?text=${encodeURIComponent(message)}')
    for (const id of ['pitch-open', 'pitch-whatsapp', 'pitch-pdf', 'pitch-pack']) expect(page).toContain(`id="${id}"`)
    expect(page).not.toMatch(/sendSms|sendMail|sendEmail|fetch\(/)
    const text = pitchMessage({ waText: 'مرحبا {company} — {deck}', waPack: ' · {pack} {price}', waInvite: ' · {link}' }, { company: 'شركة', deck: 'العرض', pack: 'Pro', price: '119', invite: null })
    expect(text).toBe('مرحبا شركة — العرض · Pro 119')
  })

  it('شاشات العرض التفاعلي وأسوام العرض المطبوع هي نفسها اللي في الملفّات', () => {
    const deck = read('components/CommercialDeck.tsx')
    const meta = deck.slice(deck.indexOf('const SLIDE_META'), deck.indexOf('\n}\n', deck.indexOf('const SLIDE_META')))
    const count = (key: string) => {
      const from = meta.indexOf(`${key}: [`)
      return (meta.slice(from, meta.indexOf('],', from)).match(/\{ image:/g) ?? []).length
    }
    expect({ fournisseurs: count('supplier'), architectes: count('architect'), client: count('client') }).toEqual(DECK_SLIDES)
    for (const file of ['public/presentations/fournisseurs.html', 'public/presentations/fournisseurs-ar.html']) {
      const html = read(file)
      for (const price of Object.values(DECK_PRICES)) expect(html, `${file} ${price}`).toContain(`data-m="${price}"`)
    }
  })

  it('«عرض الباك»: شاشة وحدها بأسوام القاعدة، والكتابة بصلاحية المتابعة ومسجّلة', () => {
    const pack = read(`${ADMIN}/prospection/[ref]/pack/page.tsx`)
    expect(pack).toContain('getPacks(true)')
    expect(pack).toContain('getAdSpaces(true)')
    const actions = read('lib/actions/esp-admin.ts')
    expect(actions).toContain("const actor = await requireStaff(locale, 'suppliers.followup')")
    expect(actions).toContain("audit(actor, 'prospect.card', 'partner_prospect', id")
  })
})

describe('A3 · ملفّ الحريف', () => {
  it('شريط خماسي: طلب جديد ← دراسة ومتري ← ديفي جاهز ← عرض مرسَل ← ورشة', () => {
    expect(['demande', 'etude', 'devis', 'offre', 'chantier'].map((s) => fileBarIndex(s as never))).toEqual([0, 1, 2, 3, 4])
    expect(barStates(2)).toEqual(['done', 'done', 'now', 'later', 'later'])
    expect(requestBarIndex({ project: null, estimate: null, offers: 0 }, false)).toBe(0)
    expect(requestBarIndex({ project: {}, estimate: { status: 'validated' }, offers: 0 }, false)).toBe(2)
    expect(espAdmin('ar').file.bar).toEqual(['طلب جديد', 'دراسة ومتري', 'ديفي جاهز', 'عرض مرسَل', 'ورشة'])
  })

  it('ملخّص الحريف يقرا الأرقام الموجودة برك (versionTotals) — ما يحسب ديفي جديد', () => {
    const q = read('lib/esp-admin-queries.ts')
    expect(q).toContain('versionTotals(')
    expect(q).not.toMatch(/\.(insert|update|upsert|delete)\(/)
    const page = read(`${ADMIN}/projets/[id]/page.tsx`)
    // merge with V4 (08/12/2026): the file's progress is V4's stage strip (FileStages), the summary is carried
    expect(page).toContain('<FileStages step={await stepRead} t={t} />')
    expect(page).toContain('id="file-summary"')
    expect(page).toContain('goLabels={e.file.go}')
  })
})

describe('A4 · لوحة الورشة', () => {
  const page = read(`${ADMIN}/chantiers/[id]/page.tsx`)

  it('شريط المراحل من القاعدة: x / n، n عمرو مكتوب باليد', () => {
    const phases = (n: number) => Array.from({ length: n }, (_, i) => ({ code: `p${i + 1}` }))
    expect(stageOf(phases(20), [{ phase_code: 'p1', progress: 100 }, { phase_code: 'p2', progress: 100 }, { phase_code: 'p3', progress: 100 }])).toEqual({ at: 4, total: 20, done: false })
    expect(stageOf(phases(8), [])).toEqual({ at: 1, total: 8, done: false })
    expect(stageOf(phases(3), phases(3).map((p) => ({ phase_code: p.code, progress: 100 })))).toEqual({ at: 3, total: 3, done: true })
    expect(page).toContain('stageOf(')
    expect(page).toContain('id="site-stage-of"')
    expect(page).not.toMatch(/\b(?:of|من) 20\b|total: 20|length: 20/)
  })

  it('ثلاث بطاقات، «تقرير الجمعة» عند فريق المهام، و«محضر التسليم» في الآخر', () => {
    for (const id of ['site-card-pay', 'site-card-story', 'site-card-needs', 'site-friday', 'site-handover']) expect(page).toContain(`id="${id}"`)
    expect(page).toContain('/tache/rapport?chantier=${id}')
    expect(handoverOpen({ at: 19, total: 20, done: false }, 'active')).toBe(false)
    expect(handoverOpen({ at: 20, total: 20, done: false }, 'active')).toBe(true)
    expect(handoverOpen({ at: 3, total: 20, done: false }, 'done')).toBe(true)
    expect(reserveLines('  شقّ في الحيط\n\n  دهن الباب ')).toEqual(['شقّ في الحيط', 'دهن الباب'])
    const action = read('lib/actions/esp-admin.ts')
    expect(action).toContain("if (!has('sites.validate') && !has('sites.all')) redirect(`${page}?err=rights`)")
    expect(action).toContain("audit(actor, 'site.handover', 'project', projectId")
  })
})

describe('A5 · حساب الشاف', () => {
  it('مبدّل واحد فوق الشاشات الثلاث', () => {
    for (const [file, on] of [
      ['khlas', 'khlas'],
      ['kashf', 'kashf'],
      ['ahda', 'ahda'],
    ])
      expect(read(`${ADMIN}/chantiers/[id]/${file}/page.tsx`), file).toContain(`<ChefTabs locale={locale} siteId={id} on="${on}"`)
    expect(espAdmin('ar').pay.tabs).toEqual({ khlas: 'خلاص الفرقة', kashf: 'كشف الشاف', ahda: 'العهدة' })
  })

  it('الناقص في العهدة: المستحقّ ناقص العهدة، والعهدة السالبة صفر، بالملّيم', () => {
    expect(payShortfall(1000, 680)).toBe(320)
    expect(payShortfall(47.5, -565.5)).toBe(47.5)
    expect(payShortfall(100, 150)).toBe(0)
    expect(payShortfall(0.3, 0.1)).toBe(0.2)
    expect(payShortfall(100, null)).toBe(0)
    const khlas = read(`${ADMIN}/chantiers/[id]/khlas/page.tsx`)
    expect(khlas).toContain('id="pay-short"')
    expect(khlas).toContain('`${siteBase}/ahda?montant=${shortfall}`')
    expect(khlas).toContain('`/${locale}/admin/projets/${id}/ahda?montant=${shortfall}`')
    // العبّاء يقرا المبلغ في الشاشتين
    expect(read(`${ADMIN}/chantiers/[id]/ahda/page.tsx`)).toContain('sp.montant')
    expect(read(`${ADMIN}/projets/[id]/ahda/page.tsx`)).toContain('defaultValue={prefill}')
  })

  it('بطاقات الخدّامة على الهاتف: «+ أكونت» و«خلّص الباقي» كبار، واللي تخلّص «شوف كشف العامل»', () => {
    const khlas = read(`${ADMIN}/chantiers/[id]/khlas/page.tsx`)
    expect(khlas).toContain('label={s3.quickAdvance} wide')
    expect(khlas).toContain('label={s3.quickPayLeft} tone="gold" wide')
    expect(khlas).toContain('{e.seeWorker}')
  })
})

describe('A6 · قصّة الورشة', () => {
  const story = { title_ar: 'دار في المنزه', title_fr: 'Maison à El Menzah', summary_ar: null, summary_fr: null, cover_media_id: null }
  const photo = (phase: string) => ({ kind: 'photo', phase_code: phase })

  it('اللازم في مراقبة الجودة هو شرط النشر نفسو (storyReady)', () => {
    for (const [s, chosen] of [
      [story, [photo('gros')]],
      [story, []],
      [{ ...story, title_fr: '' }, [photo('gros')]],
      [null, [photo('gros')]],
    ] as const) {
      const required = storyQuality(s, chosen).filter((c) => c.required)
      expect(required.every((c) => c.ok)).toBe(storyReady(s, chosen.filter((m) => m.kind === 'photo').length))
    }
  })

  it('ثلاث خطوات: التصاور ← المعطيات ← النشر', () => {
    expect(storySteps(storyQuality(story, []), false, false)).toEqual({ media: 'now', info: 'done', publish: 'later' })
    expect(storySteps(storyQuality(story, [photo('gros')]), false, true)).toEqual({ media: 'done', info: 'done', publish: 'now' })
    expect(storySteps(storyQuality(story, [photo('gros')]), true, true)).toEqual({ media: 'done', info: 'done', publish: 'done' })
    const page = read(`${ADMIN}/chantiers/[id]/histoire/page.tsx`)
    expect(page).toContain('id="story-steps"')
    expect(page).toContain('id="story-quality"')
    // المصوّر: الإعدادات المقفولة مطويّة؛ النشر لمسؤول النشر وحدو، وشرطو ما تبدّلش
    expect(page).toContain('{st.lockedFold}')
    expect(page).toContain('{story && (ready || published) ? (')
    expect(page).toContain('const ready = storyReady(story, chosenPhotos.length)')
  })
})

describe('A7 · المالية والباقات', () => {
  const page = read(`${ADMIN}/finances/page.tsx`)

  it('المؤشّرات، والجدول الواحد بأسوام القاعدة، وسطر الفريق', () => {
    for (const id of ['finance-kpis', 'kpi-invoices', 'kpi-expenses', 'kpi-revenue', 'kpi-ads', 'finance-table']) expect(page).toContain(`id="${id}"`)
    expect(page).toContain('getPacks(false)')
    expect(page).toContain('getAdSpaces(false)')
    expect(page).toContain('`${base}/utilisateurs#roles-matrix`')
  })

  it('مصفوفة الصلاحيات: المدير · الكوميرسيال · الشاف · المصوّر قبل، والخانة كلّ / جزء / لا', () => {
    expect(matrixOrder([{ code: 'resp_achats' }, { code: 'photographe' }, { code: 'chef_chantier' }, { code: 'agent_commercial' }, { code: 'super_admin' }]).map((r) => r.code)).toEqual([
      'super_admin',
      'agent_commercial',
      'chef_chantier',
      'photographe',
      'resp_achats',
    ])
    expect(cellOf(new Set(['a', 'b']), ['a', 'b'])).toBe('full')
    expect(cellOf(new Set(['a']), ['a', 'b'])).toBe('partial')
    expect(cellOf(new Set(), ['a'])).toBe('none')
    const team = read(`${ADMIN}/utilisateurs/page.tsx`)
    expect(team).toContain('id="roles-matrix"')
    // للقراءة برك: التعديل يقعد في «قوالب الأدوار» وبطاقة كلّ شخص
    const matrix = team.slice(team.indexOf('id="roles-matrix"'), team.indexOf('id="new-staff"'))
    expect(matrix).not.toContain('<form')
  })
})

describe('القاعدة والنصوص', () => {
  it('الهجرة تزيد برك وتتعاود بلا ضرر', () => {
    const sql = read('supabase/migrations/20270403090000_admin_espaces.sql')
    expect(sql).toContain('add column if not exists offered_pack')
    expect(sql).toContain('create table if not exists site_handovers')
    expect(sql).toContain('alter table site_handovers enable row level security;')
    expect(sql).not.toMatch(/\bdrop (table|column)\b|\btruncate\b|\bdelete from\b/i)
  })

  it('العربية والفرنسية بنفس المفاتيح', () => {
    const keys = (o: unknown, at = ''): string[] =>
      o && typeof o === 'object' ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => keys(v, `${at}.${k}`)) : [at]
    expect(keys(espAdmin('fr')).sort()).toEqual(keys(espAdmin('ar')).sort())
  })

  it('ما فمّاش «تشطيب كامل» ولا اسم المدير ولا تليفون السجلّ في النصوص الجديدة', () => {
    const text = read('lib/i18n/esp-admin.ts')
    expect(text).not.toContain('تشطيب كامل')
    expect(text).not.toMatch(/\b\d{2} \d{3} \d{3}\b/)
  })
})
