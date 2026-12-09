import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import {
  SCOPE_PARTS,
  cleanScope,
  confirmStatus,
  inScope,
  libraryPrices,
  lineStatus,
  refreshDiff,
  scopeFromRequest,
  typedStatus,
  unconfirmedCount,
} from '@/lib/price-status'
import { ROLE_MATRIX, isPermission } from '@/lib/rbac'
import { RIGHTS_GROUPS } from '@/lib/rights'

/**
 * مراجعة صاحب المشروع للكرّاس (26/11/2026): «مطلب اختار الأشغال الكبرى فقط، لكن الديفي خرج فيه
 * الـlots الكل. هذي أول حالة نصلحوها» · «كل بند عنده … مصدر السعر وتاريخه، وحالته: معتمد / مؤقت /
 * ناقص. إذا بند داخل في العرض مازال ناقص أو مؤقت، يتمنع الإرسال» · «المعطيات تتكتب مرّة واحدة».
 */

const read = (file: string) => readFileSync(file, 'utf8')
const migration = readdirSync('supabase/migrations').find((f) => f.endsWith('_devis_perimetre.sql')) as string
const sql = migration ? read(`supabase/migrations/${migration}`) : ''

const library = (over: Partial<Parameters<typeof libraryPrices>[0]> = {}) => ({
  labor_min: 20,
  labor_max: 30,
  labor_rate: null,
  supply_min: 40,
  supply_max: 60,
  supply_rate: null,
  supply_provisional: true,
  ...over,
})

describe('الأشطر: الديفي ياخو كان الأشغال المطلوبة', () => {
  it('المرحلة اللي اختارها الحريف ← الأشطر', () => {
    expect(scopeFromRequest('construction', 'gros_oeuvre')).toEqual(['gros_oeuvre'])
    expect(scopeFromRequest(null, 'semi_fini')).toEqual(['gros_oeuvre', 'second_oeuvre'])
    expect(scopeFromRequest('construction', 'fini')).toEqual(['gros_oeuvre', 'second_oeuvre', 'finitions'])
    // السياج «الخارج» وحدو؛ تهيئة المحلّ بلا أشغال كبرى
    expect(scopeFromRequest('cloture', null)).toEqual(['exterieurs'])
    expect(scopeFromRequest('amenagement', 'gros_oeuvre')).toEqual(['second_oeuvre', 'finitions'])
    // على البلان بلا مرحلة: الفريق يحدّد
    expect(scopeFromRequest('immeuble', null)).toBeNull()
    expect(scopeFromRequest('construction', 'inconnu')).toBeNull()
  })

  it('مطلب «الأشغال الكبرى برك»: لوط التشطيب برّا، والمشروع بلا أشطر ياخو الكلّ', () => {
    const scope = scopeFromRequest('construction', 'gros_oeuvre')
    expect(inScope('gros_oeuvre', scope)).toBe(true)
    expect(inScope('finitions', scope)).toBe(false)
    expect(inScope('second_oeuvre', scope)).toBe(false)
    expect(inScope('finitions', null)).toBe(true)
    expect(inScope(undefined, ['gros_oeuvre'])).toBe(false)
  })

  it('الأشطر من استمارة: المعروفة برك، بالترتيب، وبلاها «ما تحدّدتش»', () => {
    expect(cleanScope(['finitions', 'x', 'gros_oeuvre'])).toEqual(['gros_oeuvre', 'finitions'])
    expect(cleanScope([])).toBeNull()
    expect(cleanScope(null)).toBeNull()
    expect(SCOPE_PARTS).toEqual(['gros_oeuvre', 'second_oeuvre', 'finitions', 'exterieurs'])
  })

  it('القاعدة: شطر لكلّ لوط، وأشطر المشروع بقائمة مغلقة', () => {
    expect(sql).toContain("check (stage_part in ('gros_oeuvre', 'second_oeuvre', 'finitions', 'exterieurs'))")
    expect(sql).toContain("update work_categories set stage_part = 'gros_oeuvre' where code in ('installation', 'terrassement', 'fondations', 'structure', 'maconnerie');")
    expect(sql).toContain("work_scope <@ array['gros_oeuvre', 'second_oeuvre', 'finitions', 'exterieurs']::text[]")
  })

  it('الميتري ← الديفي: البنود برّا الأشطر ما تدخلش، ويتقال عددها', () => {
    const action = read('lib/actions/metres.ts')
    // + بنود اختيارات الحريف (26/11/2026، tests/choix-devis.test.ts)
    expect(action).toContain('const lines = worthy.filter((l) => inScope(partOf.get(l.work_category_id), scope) ||')
    expect(action).toContain("if (lines.length === 0) redirect(withFlash(page, 'err', 'metre_scope_empty'))")
    expect(action).toContain("${made.outside > 0 ? `&hors=${made.outside}` : ''}")
    expect(read('app/[locale]/admin/devis/[id]/page.tsx')).toContain('id="devis-outside-scope"')
    expect(read('components/BordereauTable.tsx')).toContain('id="bordereau-scope"')
  })
})

describe('المطلب ← المشروع: «المعطيات تتكتب مرّة واحدة»', () => {
  const action = read('lib/actions/request-project.ts')
  it('الحريف، المرحلة، الطريقة، الميزانية، طول السياج، نوع المحلّ، الغرف والحمّامات', () => {
    expect(action).toContain("citizens(full_name, phone)")
    expect(action).toContain('housing_simulations(area_m2, floors, construction_method, completion_stage, options)')
    // the newest set sent with it (a request may have several since 09/12/2026, and an open cart besides)
    expect(action).toMatch(/from\('client_projects'\)\s*\.select\('completion_stage, construction_method'\)\s*\.eq\('request_id', request\.id\)\s*\.eq\('status', 'sent'\)\s*\.order\('sent_at', \{ ascending: false \}\)\s*\.limit\(1\)/)
    expect(action).toContain('work_scope: scopeFromRequest(request.work_kind as string | null, stage)')
    for (const field of ['client_name:', 'client_phone:', 'budget_amount:', 'linear_meters:', 'space_kind:', 'rooms:', 'bathrooms:']) expect(action).toContain(field)
  })

  it('بطاقة المشروع تورّيهم، والأشطر تتبدّل منها', () => {
    expect(read('components/ProjectCard.tsx')).toContain('id="project-scope"')
    expect(read('components/ProjectForm.tsx')).toContain('<input type="hidden" name="work_scope_present" value="1" />')
    expect(read('lib/actions/projects.ts')).toContain("...(scopeTouched ? { work_scope: workScope } : {}),")
  })
})

describe('حالة السوم: معتمد / مؤقّت / ناقص', () => {
  it('من المكتبة: المعتمد «معتمد»، المدى «مؤقّت»، الفارغ «ناقص»', () => {
    expect(libraryPrices(library())).toEqual({ labor_rate: 25, supply_rate: 50, labor_price_status: 'provisional', supply_price_status: 'provisional' })
    const retained = libraryPrices(library({ labor_rate: 28, supply_rate: 45, supply_provisional: false }))
    expect(retained).toMatchObject({ labor_rate: 28, supply_rate: 45, labor_price_status: 'confirmed', supply_price_status: 'confirmed' })
    // سوم سلعة من الإنترنت يقعد «مؤقّت» حتّى كي يكون معتمد في المكتبة
    expect(libraryPrices(library({ supply_rate: 45 })).supply_price_status).toBe('provisional')
    const empty = libraryPrices(library({ labor_min: null, labor_max: null, supply_min: null, supply_max: null }))
    expect(empty).toMatchObject({ labor_rate: null, supply_rate: null, labor_price_status: 'missing', supply_price_status: 'missing' })
  })

  it('حالة السطر: أضعف الزوز؛ سطر بلا حتّى سوم «ناقص»', () => {
    expect(lineStatus({ labor_price_status: 'confirmed', supply_price_status: 'provisional' })).toBe('provisional')
    expect(lineStatus({ labor_price_status: 'missing', supply_price_status: 'confirmed' })).toBe('missing')
    expect(lineStatus({ labor_price_status: 'confirmed', supply_price_status: 'none' })).toBe('confirmed')
    expect(lineStatus({ labor_price_status: 'none', supply_price_status: 'none', materials: [] })).toBe('missing')
    expect(lineStatus({ labor_price_status: 'none', supply_price_status: 'none', materials: [{}] })).toBe('confirmed')
    expect(lineStatus({ labor_price_status: 'none', supply_price_status: 'none', equipment_rate: 100 })).toBe('confirmed')
    expect(
      unconfirmedCount([
        { labor_price_status: 'provisional', supply_price_status: 'confirmed' },
        { labor_price_status: 'missing', supply_price_status: 'provisional' },
        { labor_price_status: 'confirmed', supply_price_status: 'none' },
      ])
    ).toEqual({ provisional: 1, missing: 1 })
  })

  it('سوم يتكتب: «معتمد» لمن يعتمد، «مؤقّت» لغيرو؛ ما تبدّلش ← حالتو تقعد', () => {
    expect(typedStatus({ rate: 25, status: 'provisional' }, 30, true)).toBe('confirmed')
    expect(typedStatus({ rate: 25, status: 'provisional' }, 30, false)).toBe('provisional')
    expect(typedStatus({ rate: 25, status: 'provisional' }, 25, true)).toBe('provisional')
    expect(typedStatus({ rate: 25, status: 'confirmed' }, 25, false)).toBe('confirmed')
    expect(typedStatus({ rate: null, status: 'missing' }, 40, false)).toBe('provisional')
    expect(typedStatus({ rate: null, status: 'missing' }, null, true)).toBe('missing')
    expect(typedStatus({ rate: 40, status: 'confirmed' }, null, true)).toBe('none')
  })

  it('«اعتمد السوم»: المؤقّت يولّي معتمد، والناقص يقعد ناقص', () => {
    expect(confirmStatus('provisional')).toBe('confirmed')
    expect(confirmStatus('missing')).toBe('missing')
    expect(confirmStatus('none')).toBe('none')
  })

  it('«حدّث الأسوام»: يلقى الفرق في السوم ولّا في الحالة', () => {
    const fresh = libraryPrices(library({ labor_rate: 28 }))
    expect(refreshDiff({ id: 'a', labor_rate: 25, supply_rate: 50, labor_price_status: 'provisional', supply_price_status: 'provisional' }, fresh)).toBe(true)
    expect(refreshDiff({ id: 'a', labor_rate: 28, supply_rate: 50, labor_price_status: 'confirmed', supply_price_status: 'provisional' }, fresh)).toBe(false)
  })
})

describe('الإرسال: سوم مؤقّت ولّا ناقص يمنعو', () => {
  it('القاعدة ترفض العرض، والإصدار الجديد ينسخ الحالات', () => {
    expect(sql).toContain('create or replace function estimate_unconfirmed_lines(p_version uuid) returns integer')
    const send = sql.slice(sql.indexOf('create or replace function send_client_offer'))
    expect(send).toContain("if estimate_unconfirmed_lines(p_version) > 0 then\n    raise exception 'estimate has unconfirmed prices';")
    const copy = sql.slice(sql.indexOf('create or replace function new_estimate_version'))
    expect(copy).toContain('r.work_item_id, r.labor_price_status, r.supply_price_status, r.price_note, r.priced_at')
    expect(read('lib/client-offers.ts')).toContain("if (message.includes('unconfirmed prices')) return 'offer_prices_unconfirmed'")
  })

  it('التعبئة الأولى توقّف حماية الإصدارات المجمَّدة وترجّعها في نفس الترحيل', () => {
    expect(sql).toContain('alter table estimate_items disable trigger estimate_items_guard_trg;')
    expect(sql).toContain('alter table estimate_items enable trigger estimate_items_guard_trg;')
  })

  it('الشاشة: الزرّ مسكّر، والسبب فوق', () => {
    const offer = read('app/[locale]/admin/devis/[id]/offre/page.tsx')
    expect(offer).toContain('disabled={!validated || !pricesOk}')
    expect(offer).toContain('{t.priceStatus.sendBlocked}')
  })

  it('اللافتة <p>: ما فيهاش <p> آخر (المتصفّح يعاود يرسم الصفحة والأزرار ما تخدمش)', () => {
    for (const [file, id] of [
      ['app/[locale]/admin/devis/[id]/page.tsx', 'id="devis-provisional"'],
      ['app/[locale]/admin/devis/[id]/offre/page.tsx', 'id="offer-provisional"'],
    ] as const) {
      const source = read(file)
      const block = source.slice(source.indexOf(id), source.indexOf('</Banner>', source.indexOf(id)))
      expect(block, file).not.toContain('<p')
    }
  })
})

describe('الصلاحية «يعتمد أسوام الديفي»', () => {
  it('في الكود وفي القاعدة، للمدير العامّ والمدير والمالية', () => {
    expect(isPermission('estimates.prices')).toBe(true)
    for (const role of ['super_admin', 'admin', 'resp_financier'] as const) expect(ROLE_MATRIX[role]).toContain('estimates.prices')
    for (const role of ['resp_technique', 'ingenieur', 'resp_achats'] as const) expect(ROLE_MATRIX[role]).not.toContain('estimates.prices')
    expect(RIGHTS_GROUPS.find((g) => g.key === 'study')?.codes).toContain('estimates.prices')
    expect(sql).toContain("('estimates.prices', 'estimates',")
    expect(sql).toContain("('resp_financier', 'estimates.prices')")
  })

  it('«اعتمد السوم» يحتاجها، و«حدّث الأسوام» على المسوّدة برك', () => {
    const action = read('lib/actions/estimates.ts')
    expect(action).toContain("const actor = await requireStaff(locale, 'estimates.prices')")
    expect(action).toContain("if (!isEditable(version.status)) redirect(withFlash(page, 'err', 'estimate_frozen'))")
    // الأسوام اليوم تتقرا من وحدة server-only، موش من ملفّ العمليات
    expect(read('lib/price-queries.ts')).toContain("import 'server-only'")
    expect(action).not.toContain('export async function freshLibraryPrices')
  })
})

describe('النصوص باللغتين', () => {
  it('كلّ مفتاح في الزوز', () => {
    for (const dict of [ar, fr]) {
      for (const key of ['confirmed', 'provisional', 'missing', 'confirm', 'bannerTitle', 'refresh', 'refreshApply', 'sendBlocked', 'outsideScope'] as const) {
        expect(dict.priceStatus[key].length, key).toBeGreaterThan(1)
      }
      for (const part of SCOPE_PARTS) expect(dict.scope.parts[part].length).toBeGreaterThan(1)
      for (const code of ['metre_scope_empty', 'line_price_missing', 'refresh_none', 'offer_prices_unconfirmed'] as const) expect(dict.err[code]).toBeTruthy()
      for (const code of ['prices_confirmed', 'prices_refreshed'] as const) expect(dict.msg[code]).toBeTruthy()
    }
    expect(ar.priceStatus.confirmed).toBe('معتمد')
    expect(ar.priceStatus.provisional).toBe('مؤقّت')
    expect(ar.priceStatus.missing).toBe('ناقص')
  })
})
