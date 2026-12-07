import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { METRE_KINDS, METRE_SOURCES, devisWorthy, parsePastedMetre, parseQuantity, sourceFromText } from '@/lib/metres'

/**
 * من البلان إلى الديفي — المرحلة الأولى نصف آلية (صاحب المشروع، 20/11/2026: «ابدا ابني البروسيس
 * متاع البلان للديفي»؛ «المسؤول التقني، نصف آلي»؛ «دوفي أبروكسيماتيف على الأوّل»).
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261212090000_metres.sql')
const ACTIONS = read('lib/actions/metres.ts')
const bodyOf = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}

describe('اللصق من جدول الميتري', () => {
  it('الكمّية بفاصل أو بنقطة، وبمسافات الآلاف', () => {
    expect(parseQuantity('136,16')).toBe(136.16)
    expect(parseQuantity('1 234,5')).toBe(1234.5)
    expect(parseQuantity('1 234,560')).toBe(1234.56)
    expect(parseQuantity('m2')).toBeNull()
    expect(parseQuantity('16+5')).toBeNull()
    expect(parseQuantity('')).toBeNull()
  })

  it('صفحة «Bordereau» من ميتري Excel كما تُنسخ: الرقم، التسمية، الوحدة، الكمّية، من أين، المصدر', () => {
    const paste = [
      'Poste\tDésignation\tUnité\tQuantité\tD’où vient la quantité\tSource',
      'Terrassement',
      '1.1\tImplantation, décapage\tm2\t136,16\temprise du RDC\tmesuré',
      '1.2\tFouilles en tranchées\tm3\t\tplan de fondations\tBET',
      '1.9\tPlancher en corps creux (16+5 ou 19+6)\tm2\t294,22\tplancher haut RDC + terrasse\tlu / mesuré',
      '3.5\tPose de faïence murale\tm2\t64,06\tS.D.E.\tHYPOTHÈSE hauteur',
      '3.6\tPlinthes\tml\t137,70\tpièce par pièce\testimé',
    ].join('\n')
    const { lines, skipped } = parsePastedMetre(paste)
    expect(lines).toEqual([
      { code: '1.1', quantity: 136.16, detail: 'emprise du RDC', source: 'mesure' },
      { code: '1.9', quantity: 294.22, detail: 'plancher haut RDC + terrasse', source: 'lu' },
      { code: '3.5', quantity: 64.06, detail: 'S.D.E.', source: 'hypothese' },
      { code: '3.6', quantity: 137.7, detail: 'pièce par pièce', source: 'estime' },
    ])
    expect(skipped).toEqual([{ line: 4, code: '1.2', reason: 'no_quantity' }])
  })

  it('عمودان فقط أو بفاصلة منقوطة، والمصدر بالعربية', () => {
    // بلا عمود مصدر: مقروء من ملفّ الكمّيات (30/11/2026)
    expect(parsePastedMetre('7.1;9').lines).toEqual([{ code: '7.1', quantity: 9, detail: null, source: 'lu' }])
    expect(sourceFromText('مقيس')).toBe('mesure')
    expect(sourceFromText('مكتب الدراسات')).toBe('bet')
    expect(sourceFromText('compté')).toBe('mesure')
    expect(sourceFromText('')).toBe('lu')
    expect(sourceFromText('تقدير')).toBe('estime')
    expect(sourceFromText('شيء آخر')).toBe('estime')
  })

  it('بند بكمّية صفر لا يصير سطراً في الديفي', () => {
    expect(devisWorthy({ quantity: 0 })).toBe(false)
    expect(devisWorthy({ quantity: 0.001 })).toBe(true)
  })
})

describe('القاعدة', () => {
  it('ميتري لمشروع، تقريبي أو نهائي، والقوائم نفسها في الشفرة', () => {
    expect(SQL).toContain('project_id uuid not null references projects (id) on delete restrict')
    expect(SQL).toContain(`check (kind in (${METRE_KINDS.map((k) => `'${k}'`).join(', ')}))`)
    expect(SQL).toContain(`check (source in (${METRE_SOURCES.map((s) => `'${s}'`).join(', ')}))`)
    expect(SQL).toContain("check (status in ('draft', 'validated', 'archived'))")
    expect(SQL).toContain('plan_document_id uuid references project_documents (id)')
  })

  it('المصادقة تجمّد: السطور لا تتبدّل إلّا في المسودّة، والميتري لا يتبدّل إلّا ربطه بديفيه مرّة وأرشفته', () => {
    expect(SQL).toContain("if v_status is distinct from 'draft' then")
    expect(SQL).toContain("(to_jsonb(new) - 'status' - 'estimate_id' - 'updated_at') is distinct from")
    expect(SQL).toContain('(old.estimate_id is not null and new.estimate_id is distinct from old.estimate_id)')
    expect(SQL).toContain('alter table metres enable row level security;')
    expect(SQL).toContain('alter table metre_lines enable row level security;')
  })
})

describe('الأفعال', () => {
  it('المسؤول التقني يصادق (estimates.validate)، والديفي من ميتري مصادَق عليه فقط ومرّة واحدة', () => {
    expect(bodyOf(ACTIONS, 'validateMetreAction')).toContain("await requireStaff(locale, 'estimates.validate')")
    const gen = bodyOf(ACTIONS, 'generateDevisAction')
    expect(gen).toContain("if (metre.status !== 'validated') redirect(withFlash(page, 'err', 'metre_not_validated'))")
    expect(gen).toContain("if (metre.estimate_id) redirect(withFlash(page, 'err', 'metre_has_devis'))")
  })

  it('الديفي: create_estimate (نسب الربح من الإعدادات)، سطر لكلّ بند بكمّية، سعر اليد والسلعة من المكتبة', () => {
    const gen = bodyOf(ACTIONS, 'generateDevisAction')
    expect(gen).toContain("sb().rpc('create_estimate'")
    expect(gen).toContain('.filter(devisWorthy)')
    // اليد والسلعة من المكتبة، بحالتها (معتمد / مؤقّت / ناقص) — 26/11/2026
    expect(gen).toContain("const priced = w ? libraryPrices(w) : { labor_rate: null, supply_rate: null, labor_price_status: 'missing' as const, supply_price_status: 'missing' as const }")
    expect(gen).toContain('...priced,')
    expect(gen).toContain("'ديفي تقريبي'")
  })

  it('اللصق لا يخمّن: الرقم المجهول والبند بلا كمّية يُقالان', () => {
    // اللصق والملفّ (29/11/2026) يمشيو في نفس الطريق
    expect(bodyOf(ACTIONS, 'importMetreAction')).toContain("await importParsed(actor, metre, page, parsed, locale, 'paste')")
    expect(bodyOf(ACTIONS, 'uploadMetreAction')).toContain('await importParsed(actor, metre, page, parsed, locale, kind)')
    const imp = ACTIONS.slice(ACTIONS.indexOf('async function importParsed('), ACTIONS.indexOf('function bestSheet('))
    expect(imp).toContain('unknown.push(line.code)')
    expect(imp).toContain("report.set('noqty'")
    expect(imp).toContain("await audit(actor, 'metre.import'")
  })

  it('كلّ فعل يطلب صلاحيته، وكلّ نصّ له عربيّه وفرنسيّه', () => {
    for (const name of ['createMetreAction', 'saveMetreAction', 'addMetreLineAction', 'saveMetreLineAction', 'deleteMetreLineAction', 'importMetreAction']) {
      expect(bodyOf(ACTIONS, name), name).toContain("await requireStaff(locale, 'estimates.metre')")
    }
    // الديفي من المتري فتحُ ديفي: لمن يحضّر الديفيات (25/11/2026)
    expect(bodyOf(ACTIONS, 'generateDevisAction')).toContain("await requireStaff(locale, 'estimates.prepare')")
    for (const k of METRE_KINDS) expect(ar.metres.kinds[k] && fr.metres.kinds[k]).toBeTruthy()
    for (const s of METRE_SOURCES) expect(ar.metres.sources[s] && fr.metres.sources[s]).toBeTruthy()
    for (const code of ['metre_frozen', 'metre_empty', 'metre_not_validated', 'metre_has_devis', 'metre_paste_empty', 'metre_item_required', 'metre_title_required'] as const) {
      expect(ar.err[code] && fr.err[code], code).toBeTruthy()
    }
  })

  it('في صفحة المشروع: بطاقة الميتري لمن يرى الديفيات، والبلانات وثائق المشروع من نوع «بلان»', () => {
    const project = read('app/[locale]/admin/projets/[id]/page.tsx')
    // ملفّ المشروع (26/11/2026): الميتري في خانة «الدراسة والكمّيات»، والخانة لمن يرى الديفيات؛
    // كيما V3 (05/12/2026) الخانة «الدراسة والديفي» فيها الديفيات زادة، والميتري يبقى لمن يرى الديفيات
    expect(read('lib/project-file.ts')).toContain("if (tab === 'etude') return canSeeEstimates || has('citizens.read')")
    expect(project).toContain("{open === 'etude' && <EtudeTab />}")
    expect(project).toMatch(/function EtudeTab\(\) \{\s*return \(\s*<>\s*\{canSeeEstimates && <StudySummary \/>\}\s*\{canSeeEstimates && \(\s*<MetresCard/)
    const card = read('components/MetresCard.tsx')
    expect(card).toContain("docs.filter((d) => d.kind === 'plan')")
    expect(card).toContain("kinds={['plan']}")
    const page = read('app/[locale]/admin/metres/[id]/page.tsx')
    expect(page).toContain("await requireStaff(locale, 'estimates.read')")
    // «حضّر الديفي» (28/11/2026): «ابعث للمصادقة» يجمّد الكمّيات، والإدارة تصادق على الديفي
    expect(page).toContain("canSend={has('estimates.prepare')}")
  })
})
