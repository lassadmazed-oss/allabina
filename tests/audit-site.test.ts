import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { carryQuery } from '@/lib/lang-link'

/**
 * تصليحات التقرير الخارجي على الموقع (AL_LABINA_Audit_Site_2026-11-28) — سيف: «كمل نخدم … سجل وانشر»، والأمثلة
 * وصفحة التمويل يقعدو كيما هوما (مرحلة التجربة).
 */

const read = (file: string) => readFileSync(file, 'utf8')

describe('اللغة الأخرى بنفس الاختيارات', () => {
  it('الاختيارات تتعدّى كيما هي، والصفحة اللي في «next» تتبدّل لغتها', () => {
    expect(carryQuery('?kind=construction&surface=120&etages=1&methode=bloc&stage=gros_oeuvre', 'fr')).toBe('?kind=construction&surface=120&etages=1&methode=bloc&stage=gros_oeuvre')
    expect(carryQuery('?next=%2Far%2Fcitoyen%2Fdemandes%2Fnouvelle%3Ftravaux%3Dmaison', 'fr')).toBe('?next=%2Ffr%2Fcitoyen%2Fdemandes%2Fnouvelle%3Ftravaux%3Dmaison')
    expect(carryQuery('next=/fr/commencer', 'ar')).toBe('?next=%2Far%2Fcommencer')
    expect(carryQuery('?q=/arbre', 'fr')).toBe('?q=%2Farbre')
    expect(carryQuery('', 'fr')).toBe('')
    expect(carryQuery('?', 'ar')).toBe('')
  })

  it('كلّ روابط اللغة (الرأس العمومي، القائمة، فضاءات الإدارة والشركاء) تمرّ بنفس الرابط', () => {
    const header = read('components/PublicHeader.tsx')
    // رأس التصميم (06/12/2026): في شريط الرأس (nav-util) وفي قائمة الهاتف (mm-meta)؛ وزادت الثالثة في رأس التليفون
    // (ds-lang-phone، صاحب المشروع 09/12/2026: «زرّ اللغة لازم يبان في رأس التليفون») — نفس الرابط
    expect(header.split('<LangLink href={`/${other}${path}`} other={other}').length - 1).toBe(3)
    expect(header).not.toContain('<Link href={`/${other}${path}`}')
    // وأسفل الصفحة (التصميم زاد فيه «اللغة الأخرى»): نفس الرابط، في نفس الصفحة، موش <Link> للصفحة الأولى
    expect(read('components/SiteFooter.tsx')).not.toContain('{ href: `/${other}`, label: t.common.otherLang')
    expect(read('components/NavLinks.tsx')).toContain('<LangLink href={href} other={other}')
    const link = read('components/LangLink.tsx')
    expect(link).toContain('carryQuery(window.location.search, other) + window.location.hash')
    expect(link).toContain('router.push(href + extra)')
  })
})

describe('مطلب واحد ولو يتبعث مرّتين', () => {
  it('زرّ الإرسال يتسكّر من الضغطة الأولى (صفحة المطلب ولوحة «مشروعي»)', () => {
    expect(read('components/SubmitOnce.tsx')).toContain('disabled={disabled || pending}')
    // «ابعثلنا» order F (07/12/2026): the page loads, SendView draws the form
    const page = read('app/[locale]/citoyen/(espace)/demandes/nouvelle/page.tsx') + read('components/espaces/client/SendView.tsx')
    expect(page).toContain('<SubmitOnce className={`${btnGold} min-h-12 w-full sm:w-auto`} pendingLabel={t.common.sending}>')
    expect(page).not.toMatch(/<button type="submit" className=\{`\$\{btnGold\} min-h-12/)
    // «اختياراتي» compact (08/12/2026): the same button in the space's own shape
    expect(read('app/[locale]/citoyen/(espace)/projet/page.tsx')).toContain('<SubmitOnce disabled={!board.lines.some((l) => l.available)} className="es-btn es-btn-yellow cx-ch-send" pendingLabel={t.common.sending}>')
    expect(ar.common.sending).toBe('قاعد يتبعث…')
    expect(fr.common.sending).toBeTruthy()
  })

  it('القاعدة: نفس الحريف واحد ورا الآخر، ونفس المطلب في الدقيقتين يرجع نفس الرقم', () => {
    const sql = read('supabase/migrations/20270204090000_mutlab_wahid.sql')
    expect(sql).toContain("perform pg_advisory_xact_lock(hashtext('housing_request:' || p_citizen::text));")
    expect(sql).toContain("and r.created_at > now() - interval '2 minutes'")
    expect(sql).toContain("and r.status = 'new'")
    expect(sql.indexOf('if v_id is not null then')).toBeLessThan(sql.indexOf('insert into housing_requests'))
    // نفس الإمضاء: العمليات الثلاثة اللي تناديها ما تتبدّلش
    expect(sql).toContain('create or replace function create_housing_request(\n  p_citizen uuid, p_type text, p_gov text, p_area numeric, p_level text, p_description text, p_actor uuid\n) returns uuid')
  })

  it('البلان ما يتزادش مرّتين لنفس المطلب، والنسخة الثانية تتفسخ', () => {
    const answers = read('lib/request-answers.ts')
    expect(answers).toContain(".eq('size_bytes', plan.size)")
    expect(answers.indexOf("await removeStored('citizen', plan.path)\n    return")).toBeLessThan(answers.indexOf(".from('application_documents')\n    .insert("))
  })
})

describe('الحاسبة أوضح', () => {
  const SIM = read('app/[locale]/simulateur/simulateur-view.tsx')

  it('المحلّ: «ابدا دراسة التهيئة» هي الخطوة الجاية، بلا رقم مخترع', () => {
    // التصميم (07/12/2026): بطاقة «التقدير المفصّل» متاع المحلّ (shopSheet) — الملاحظة، «ابدا دراسة التهيئة»، وحتّى مبلغ
    const shop = SIM.slice(SIM.indexOf('const shopSheet = () =>'), SIM.indexOf('const gate = () =>'))
    expect(shop).toContain('{w.amenagementNote}')
    expect(shop).toContain('{w.studyAmenagement}')
    expect(shop).not.toContain('formatMoney')
    expect(shop).not.toContain('<Dt ')
    expect(shop).not.toContain('totals(')
    expect(ar.works.studyAmenagement).toBe('ابدا دراسة التهيئة')
  })

  it('الدار: شنوّة داخل في المرحلة وشنوّة لا، من لوطات الأشغال (/admin/lots)', () => {
    expect(read('lib/public-cache.ts')).toContain("export const publicStageLots = kept('stage-lots'")
    expect(SIM).toContain('publicStageLots()')
    expect(SIM).toContain('const parts = STAGE_PARTS[run.stage] as readonly string[]')
    const box = SIM.slice(SIM.indexOf('id="sim-included"'), SIM.indexOf('id="sim-range"'))
    expect(box).toContain('.filter((part) => parts.includes(part))')
    expect(box).toContain("stageLots.some((l) => !parts.includes(l.stage_part ?? ''))")
    expect(box).toContain('{t.sim.notIncluded}')
    expect(box).toContain('{t.sim.includedTaxNote}')
    expect(ar.sim.includedTitle).toBe('شنوّة داخل في هالتقدير')
  })
})
