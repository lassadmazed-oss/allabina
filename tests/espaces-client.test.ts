import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { currentStageNo, isPaymentMethod, monthsOf, offerSections, overallOf, paidShare, paymentsStatement, stageStates } from '@/lib/client-space-calc'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { activeNav, matchLength } from '@/lib/nav-match'

/**
 * فضاء الحريف كيما «استوديو التصميم» (صاحب المشروع، 07/12/2026: «هاذم الحاجات اللي نحبّها تكون في الموقع، اعملها
 * بالضبط … موش التصميم، التنظيم والوظائف وكيفاش تخدم»): خمسة أبواب — تقدّم مشروعي · الديفي والعقد · صور الورشة ·
 * اختياراتي وحسابي · اقتراحي وتجربتي (C1–C4، public/pitch/design-proposal.html).
 */

const read = (file: string) => readFileSync(file, 'utf8')
const LAYOUT = read('app/[locale]/citoyen/(espace)/layout.tsx')
const HOME = read('app/[locale]/citoyen/(espace)/page.tsx')
const DEVIS = read('app/[locale]/citoyen/(espace)/devis/page.tsx')
const SITE = read('app/[locale]/citoyen/(espace)/chantier/page.tsx')
const VOICE = read('app/[locale]/citoyen/(espace)/avis/page.tsx')
const CHOICES = read('app/[locale]/citoyen/(espace)/projet/page.tsx')
const PARTS = read('components/client/ClientParts.tsx')
const LIB = read('lib/client-space.ts')
const ACTIONS = read('lib/actions/projects.ts')
const SQL = read('supabase/migrations/20270401090000_client_payments.sql')

describe('الأبواب الثلاثة (order F, 07/12/2026)', () => {
  it('مشروعي · اختياراتي · حسابي؛ كلّ صفحة قديمة تقعد تحت بابها، وما تتنحّى حتّى وحدة', () => {
    // owner, 08/12/2026 («something like profile»): the doors are the pages of the profile hub (ClientFrame)
    const hrefs = [...LAYOUT.matchAll(/\bhref: ([^,\n]+),/g)].map((m) => m[1])
    // «بطاقتي» (بطاقة اللّبنة، 11/12/2026): صفحة زايدة في «حسابي» على الهاتف، الأبواب الثلاثة ما تبدّلوش
    expect(hrefs).toEqual(['base', '`${base}/documents`', '`${base}/projet`', '`${base}/carte`', '`${base}/profil`'])
    // الديفي والعقد، المطالب وعروضها، صور الورشة: تحت «مشروعي»؛ «اقتراحي وتجربتي» تنحّات (owner 08/12/2026)
    expect(LAYOUT).toContain('also: [`${base}/devis`, `${base}/demandes`, `${base}/chantier`]')
    expect(LAYOUT).not.toContain('/avis')
    // owner, 08/12/2026: «مشروعي» opens them from each project's popup (components/espaces/client/ProjectsHome.tsx)
    const view = read('components/espaces/client/ProjectsHome.tsx')
    for (const door of ['/devis`', '/demandes/${c.id}/chantier`']) expect(view).toContain(`href: \`\${base}${door}`)
    expect(view).not.toContain('/avis')
    for (const dict of [ar, fr]) expect(Object.keys(dict.v4espaces.home.doors)).toEqual(['requests', 'projects', 'itemsPage', 'designsPage', 'page', 'account', 'project', 'choices', 'me'])
    expect(ar.v4espaces.home.doors.project).toBe('مشروعي')
  })

  it('الباب المفتوح: الأطول يربح، `exact` للرئيسية، و`*` قطعة وحدة', () => {
    const items = [
      { href: '/ar/citoyen', exact: true },
      { href: '/ar/citoyen/devis', also: ['/ar/citoyen/demandes'] },
      { href: '/ar/citoyen/chantier', also: ['/ar/citoyen/demandes/*/chantier'] },
    ]
    expect(activeNav('/ar/citoyen', items)).toBe('/ar/citoyen')
    expect(activeNav('/ar/citoyen/devis', items)).toBe('/ar/citoyen/devis')
    expect(activeNav('/ar/citoyen/demandes/abc', items)).toBe('/ar/citoyen/devis')
    expect(activeNav('/ar/citoyen/demandes/abc/chantier', items)).toBe('/ar/citoyen/chantier')
    expect(activeNav('/ar/citoyen/inconnu', items)).toBeNull()
    expect(matchLength('/ar/citoyen/x', '/ar/citoyen', true)).toBe(-1)
    expect(matchLength('/ar/citoyen/devis', '/ar/citoyen/devis?x=1')).toBe('/ar/citoyen/devis'.length)
  })
})

describe('الحسابات', () => {
  const phases = [{ code: 'a' }, { code: 'b' }, { code: 'c' }, { code: 'd' }]

  it('المراحل: المكتملة، أوّل وحدة ما كملتش جارية، والباقي قادم؛ والتقدّم معدّلها', () => {
    const stages = stageStates(phases, [
      { phase_code: 'a', progress: 100 },
      { phase_code: 'b', progress: 40 },
      { phase_code: 'c', progress: 0 },
    ])
    expect(stages.map((s) => s.state)).toEqual(['done', 'current', 'next', 'next'])
    expect(currentStageNo(stages)).toBe(2)
    expect(overallOf(stages)).toBe(35)
    const done = stageStates(phases, phases.map((p) => ({ phase_code: p.code, progress: 120 })))
    expect(done.every((s) => s.state === 'done' && s.progress === 100)).toBe(true)
    expect(currentStageNo(done)).toBe(4)
  })

  it('كشف الدفعات بالمليم: الملغاة ما تتحسبش، والباقي من العقد', () => {
    const installments = [
      { id: 'i2', label: 'الأساس', amount: 50000, due_date: null, phase_code: null, sort: 20 },
      { id: 'i1', label: 'تسبقة', amount: 30000.1, due_date: null, phase_code: null, sort: 10 },
    ]
    const pay = (id: string, installment_id: string | null, amount: number, cancelled_at: string | null = null) => ({ id, installment_id, amount, paid_on: '2026-12-01', method: 'virement', reference: null, cancelled_at })
    const s = paymentsStatement(installments, [pay('p1', 'i1', 30000.1), pay('p2', 'i2', 20000), pay('p3', null, 1000.2), pay('p4', 'i2', 9999, '2026-12-02')], 100000)
    expect(s.lines.map((l) => [l.id, l.state, l.paid, l.rest])).toEqual([
      ['i1', 'paid', 30000.1, 0],
      ['i2', 'partial', 20000, 30000],
    ])
    expect(s.loose.map((p) => p.id)).toEqual(['p3'])
    expect(s.agreed).toBe(80000.1)
    expect(s.paid).toBe(51000.3)
    expect(s.rest).toBe(48999.7)
    expect(paidShare(s.paid, 100000)).toBe(51)
    expect(paidShare(10, null)).toBeNull()
  })

  it('الأبواب الكبرى: النسب والمبالغ يطابقو مجموع العرض بالضبط', () => {
    const rows = [
      { part: 'finitions', amount: 39 },
      { part: 'gros_oeuvre', amount: 30 },
      { part: 'gros_oeuvre', amount: 9 },
      { part: 'second_oeuvre', amount: 22 },
      { part: 'exterieurs', amount: 0 },
    ]
    const sections = offerSections(rows, ['gros_oeuvre', 'second_oeuvre', 'finitions', 'exterieurs'], 197600)
    expect(sections.map((s) => s.part)).toEqual(['gros_oeuvre', 'second_oeuvre', 'finitions'])
    expect(sections.map((s) => s.share)).toEqual([39, 22, 39])
    expect(sections.map((s) => s.amount)).toEqual([77064, 43472, 77064])
    expect(Math.round(sections.reduce((sum, s) => sum + s.amount, 0) * 1000)).toBe(197600000)
    expect(offerSections([], ['gros_oeuvre'], 100)).toEqual([])
  })

  it('المدّة بالأشهر، وطرق الخلاص', () => {
    expect(monthsOf(240)).toBe(8)
    expect(monthsOf(31)).toBe(2)
    expect(monthsOf(null)).toBeNull()
    expect(isPaymentMethod('cheque')).toBe(true)
    expect(isPaymentMethod('bitcoin')).toBe(false)
  })
})

describe('الشاشات', () => {
  it('«مشروعي» (order F): الدار، 7 خطوط، الخطوة الجاية بزرّ واحد، شكون معايا، «شنوّة صار»', () => {
    const view = read('components/espaces/client/ClientHome.tsx')
    for (const part of ['<HouseHero ', '<StageBars ', '<NextBand id="home-next"', '<WithMe id="home-with"', '<WhatHappened id="home-feed"']) expect(view).toContain(part)
    // owner, 08/12/2026: the real home is now ProjectsHome (one card per project); ClientHome stays for the dev preview
    expect(HOME).toContain('<ProjectsHome')
    // الأرقام الثلاثة والمراحل خرجو من أوّل شاشة لـ«صور الورشة»، ما تنحّاوش
    for (const part of ['<ClientKpis ', '<StageStrip ']) expect(SITE).toContain(part)
    for (const id of ['id="kpi-budget"', 'id="kpi-paid"', 'id="kpi-progress"', 'id="client-stages"']) expect(PARTS).toContain(id)
    // ما عندوش مطلب: «ابدأ» بالذهبي (ولّا «ابعث» كي عندو اختيارات)؛ والعرض يتحلّ من الكارت متاعو
    const home = read('components/espaces/client/ProjectsHome.tsx')
    // Saif 11/12/2026: the two buttons are full width in «دارك تبدا من هنا»
    expect(home).toContain('<Link href={`/${locale}/commencer`} className="es-btn es-btn-yellow es-btn-block" id="cx-start">')
    expect(home).toContain('<Link href={`${base}/demandes/nouvelle`} className="es-btn es-btn-line es-btn-block" id="cx-send">')
    expect(home).toContain('{ href: `${base}/demandes/${c.id}/offre/${c.offer.id}`, label: x.seeOffer')
  })

  it('C2: الثلاث مبالغ بالحروف، المدّة، الأبواب الكبرى، والزرّين يحلّو ورقتهم في نفس الصفحة (order F)', () => {
    const view = read('components/espaces/client/DevisView.tsx')
    for (const id of ['id="client-offer-ht"', 'id="client-offer-vat"', 'id="client-offer-ttc"', 'id="client-offer-sections"']) expect(view).toContain(id)
    // the same two sheets as the offer page (same action, same rule): 2 taps, no page load
    expect(view).toContain('<SheetOpen id="client-offer-accept" target={ACCEPT_SHEET} className="es-btn es-btn-yellow">')
    expect(view).toContain('<SheetOpen id="client-offer-change" target={REMARKS_SHEET}')
    expect(view).toContain('{quote?.answerable && <OfferSheets ')
    expect(DEVIS).toContain('answerable: canRespond(offer, loaded.version.status, todayIso())')
    // «مطالبي» (requests, notifications, simulations): in a sheet from «⋯», read only when asked
    expect(DEVIS).toContain('requests={sp.demandes ? <RequestsBlock ')
    expect(view).toContain('<Sheet id={REQUESTS_SHEET} param="demandes"')
    // every request is a card of «مشروعي», and its popup opens the request's page
    expect(read('components/espaces/client/ProjectsHome.tsx')).toContain('{ href: `${base}/demandes/${c.id}`, label: x.requestPage')
  })

  it('القبول يفتح باب «صور الورشة»؛ الملاحظات ترجع للعرض', () => {
    const offers = read('lib/actions/client-offers.ts')
    expect(offers).toContain("redirect(accept ? withFlash(`${home}/chantier`, 'ok', 'offer_accepted') : withFlash(page, 'ok', 'offer_declined'))")
    expect(SITE).toContain('<Flash ok={sp.ok} err={sp.err} t={t} />')
  })

  it('C3: المراحل، آخر التقارير، كشف الدفعات، ومسؤول المشروع — يتفرّج برك', () => {
    for (const part of ['<StageStrip ', '<ClientReports ', '<PaymentsStatement ', '<LeadCard ', 'id="client-reports-all"']) expect(SITE).toContain(part)
    expect(SITE).not.toMatch(/<form|@\/lib\/actions/)
    expect(PARTS).toContain('id="client-statement"')
    expect(PARTS).toContain('id="client-lead-call" href={`tel:+216${phone}`}')
  })

  it('C4: سلّة الاختيارات وحدها (معطياتي في «الإعدادات»)؛ و«اقتراحي وتجربتي» تنحّات', () => {
    // «اختياراتي» compact (manager 08/12/2026: «one card, the AccountCard removed»): the name, the e-mail, the
    // governorate and the company door live in the settings page, the phone in its own part there
    expect(CHOICES).not.toContain('AccountCard')
    expect(CHOICES).toContain('<BoardTiles lines={board.lines}')
    const settings = read('app/[locale]/citoyen/(espace)/profil/page.tsx')
    for (const field of ['id="st-name"', 'id="st-email"', 'id="st-gov"', "'phone'", 'id="cst-company"']) expect(settings).toContain(field)
    // owner 08/12/2026 («remove this»): the old address lands on «مشروعي», the card is gone
    expect(VOICE).toContain("redirect(`/${locale}/citoyen`)")
    expect(existsSync('components/IqtirahiCard.tsx')).toBe(false)
  })

  it('كلّ قراءة بمعرّف ملفّ صاحب الجلسة', () => {
    for (const page of [HOME, DEVIS, SITE]) expect(page).toContain('await requireCitizen(locale)')
    expect(LIB).toContain(".eq('citizen_id', citizenId)")
    expect(LIB).toContain(".eq('status', 'validated')")
  })
})

describe('المقبوض من الحريف', () => {
  it('الجدول يزيد برك: مبلغ موجب، طريقة من القائمة، ويتلغى ما يتفسخش', () => {
    expect(SQL).toContain('create table if not exists client_payments (')
    expect(SQL).toContain('amount numeric(16, 3) not null check (amount > 0)')
    expect(SQL).toContain("check (method in ('especes', 'cheque', 'virement', 'traite', 'autre'))")
    expect(SQL).toContain('check ((cancelled_at is null) = (cancelled_by is null))')
    expect(SQL).toContain('alter table client_payments enable row level security;')
    expect(SQL).not.toMatch(/\b(drop|delete from|alter table (?!client_payments))/i)
  })

  it('العمليتين: صلاحيات الأقساط، سجلّ التدقيق، والإلغاء بلا فسخ', () => {
    const add = ACTIONS.slice(ACTIONS.indexOf('export async function addClientPaymentAction'), ACTIONS.indexOf('export async function cancelClientPaymentAction'))
    const cancel = ACTIONS.slice(ACTIONS.indexOf('export async function cancelClientPaymentAction'), ACTIONS.indexOf('// ───────────────────────────────────────────────── اللوطات'))
    for (const body of [add, cancel]) expect(body).toContain("if (!actor.permissions.has('projects.contract') && !actor.permissions.has('budgets.instalments')) redirect(`/${locale}/interdit`)")
    expect(add).toContain("await audit(actor, 'project.payment_add', 'project', projectId,")
    expect(add).toContain(".eq('id', installmentId).eq('project_id', projectId)")
    expect(cancel).toContain("await audit(actor, 'project.payment_cancel', 'project', projectId, { before })")
    expect(cancel).not.toContain('.delete()')
    for (const dict of [ar, fr]) {
      expect((dict.journal.actions as Record<string, string>)['project.payment_add']).toBeTruthy()
      expect((dict.journal.actions as Record<string, string>)['project.payment_cancel']).toBeTruthy()
    }
  })

  it('في مالية المشروع، تحت الأقساط', () => {
    const page = read('app/[locale]/admin/projets/[id]/page.tsx')
    expect(page.indexOf('<InstallmentsCard ')).toBeLessThan(page.indexOf('<ClientPaymentsCard'))
    expect(page).toContain('canManage={canPlanPayments}')
  })
})
