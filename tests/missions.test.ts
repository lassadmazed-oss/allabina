/**
 * مهام المعماريين، و«نشط» موش «مفعّل» (الـCRM، الدفعة الثالثة، 25/11/2026). خطّة الشركاء: «فضاء المعماري: … المهام
 * المسندة. يشوف الوثائق اللازمة للمهمة، ويرفع عرض المهمة والبلانات والتقارير. ما يدخلش لملفات مشاريع أخرى.» و«نفرّقو
 * بين شريك مفعّل وشريك نشط: النشط جاوب على طلب سعر أو تعامل مع مهمة فعلية.»
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { REQUEST_TAB_PATH, requestTabKeys } from '@/lib/esp-partenaire'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { MISSION_STATUSES, activeReason, architectCan, isMissionOpen, isWorkedMission, offerProblem, parseAmount, teamCan } from '@/lib/missions'
import { PERMISSIONS, ROLE_MATRIX } from '@/lib/rbac'

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270112090000_missions_architectes.sql')
const ACTIONS = read('lib/actions/missions.ts')
const QUERIES = read('lib/mission-queries.ts')
const ROUTE = read('app/api/files/[kind]/[id]/route.ts')
const PARTNER_PAGE = read('app/[locale]/fournisseur/(portal)/missions/[ref]/page.tsx')
const PORTAL = read('app/[locale]/fournisseur/(portal)/layout.tsx')
/** V4 (agent 4): the CRM card and the account are one partner file now (both addresses render PartnerFile) */
const CARD = [read('app/[locale]/admin/prospection/[ref]/page.tsx'), read('components/admin/areas/partners/PartnerFile.tsx'), read('components/admin/areas/partners/FileSection.tsx')].join('\n')
const bodyOf = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}

describe('المسار', () => {
  it('نفس الحالات في القاعدة وفي الشفرة', () => {
    const latestSql = read('supabase/migrations/20270330090000_packs_portfolio_reponses.sql')
    const check = latestSql.slice(latestSql.indexOf('check (status in ('))
    expect([...check.slice(0, check.indexOf('))')).matchAll(/'([a-z]+)'/g)].map((m) => m[1])).toEqual([...MISSION_STATUSES])
  })

  it('المعماري: يبعث عرضو ويبدّلو قبل القرار، يعتذر، يرفع خدمتو بعد ما يتقبل، ويسلّم', () => {
    expect(architectCan('sent', 'offer')).toBe(true)
    expect(architectCan('offered', 'offer')).toBe(true)
    expect(architectCan('accepted', 'offer')).toBe(false)
    expect(architectCan('sent', 'decline')).toBe(true)
    expect(architectCan('accepted', 'decline')).toBe(false)
    expect(architectCan('sent', 'upload')).toBe(false)
    expect(architectCan('accepted', 'upload')).toBe(true)
    expect(architectCan('accepted', 'deliver')).toBe(true)
    expect(architectCan('delivered', 'deliver')).toBe(false)
    for (const s of ['done', 'declined', 'refused', 'cancelled']) for (const step of ['offer', 'decline', 'upload', 'deliver'] as const) expect(architectCan(s, step), `${s} ${step}`).toBe(false)
  })

  it('اللَّبنة: تقرّر في العرض، تستلم ولّا ترجّع، وتلغي قبل التسليم', () => {
    expect(teamCan('offered', 'accept')).toBe(true)
    expect(teamCan('sent', 'accept')).toBe(false)
    expect(teamCan('delivered', 'close')).toBe(true)
    expect(teamCan('delivered', 'return')).toBe(true)
    expect(teamCan('accepted', 'close')).toBe(false)
    expect(teamCan('accepted', 'cancel')).toBe(true)
    expect(teamCan('delivered', 'cancel')).toBe(false)
    expect(teamCan('done', 'share')).toBe(false)
    expect(isMissionOpen('delivered')).toBe(true)
    expect(isMissionOpen('done')).toBe(false)
  })

  it('العرض: أجل اليوم ولّا بعدو، أتعاب رقم موجب', () => {
    expect(offerProblem({ due: '2026-11-25', fee: 1500, today: '2026-11-25' })).toBeNull()
    expect(offerProblem({ due: '2026-11-24', fee: 1500, today: '2026-11-25' })).toBe('offer_due')
    expect(offerProblem({ due: '', fee: 1500, today: '2026-11-25' })).toBe('offer_due')
    expect(offerProblem({ due: '2026-12-01', fee: 0, today: '2026-11-25' })).toBe('offer_fee')
    expect(offerProblem({ due: '2026-12-01', fee: null, today: '2026-11-25' })).toBe('offer_fee')
    expect(parseAmount('12 500,500')).toBe(12500.5)
    expect(parseAmount('12500.5')).toBe(12500.5)
    expect(parseAmount('1,200')).toBe(1.2)
    expect(parseAmount('abc')).toBeNull()
  })
})

describe('نشط موش مفعّل', () => {
  it('المزوّد: جاوب على طلب سعر؛ المعماري: عندو مهمة تقبل عرضها؛ البنك: لا', () => {
    expect(activeReason('ciment', { quotes: 1, missions: 0 })).toBe('quote')
    expect(activeReason('ciment', { quotes: 0, missions: 3 })).toBeNull()
    expect(activeReason('architecte', { quotes: 0, missions: 1 })).toBe('mission')
    expect(activeReason('architecteinterieur', { quotes: 5, missions: 0 })).toBeNull()
    expect(activeReason('banque', { quotes: 9, missions: 9 })).toBeNull()
    expect(isWorkedMission('accepted')).toBe(true)
    expect(isWorkedMission('offered')).toBe(false)
  })

  it('في البطاقة: «نشط» ولّا «مفعّل وموش نشط بعد»، و«كلّفو بمهمة» للمعماري', () => {
    expect(CARD).toContain('activeReason(partner.trade, activity)')
    expect(CARD).toContain('id="partner-active"')
    expect(CARD).toContain('id="assign-mission"')
    expect(QUERIES).toContain("sb().from('supplier_quotes').select('supplier_id').in('supplier_id', ids)")
  })
})

describe('الصلاحية والأقفال', () => {
  it('علامة وحدة جديدة: «يكلّف معماري بمهمة»، تنسخ من «يفتح مشروعاً» يوم التبديل', () => {
    expect(PERMISSIONS).toContain('projects.missions')
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length)
    // 72، زائد النقلة (sites.transport، purchases.transport)، زائد هاذي، زائد «مسؤول النشر والمونتاج» (media.publish، 25/11/2026)
    // +1 (26/11/2026): «يعتمد أسوام الديفي» (estimates.prices)
    // + citizens.delete (السلّة، 29/11/2026)
    // + projects.delete (سلّة المشاريع، 30/11/2026)
    // + suppliers.delete (سلّة الشركاء، 09/12/2026)
    // + expenses.analytics («تحليل المصاريف»، 09/12/2026)
    // + staff.read، staff.manage (ملفّات الفريق، 10/12/2026)
    // + stats.read («الإحصائيات»، 23/12/2026)
    expect(PERMISSIONS.length).toBe(84)
    expect(read('lib/rbac.ts')).toContain("'projects.missions': 'projects.read',")
    for (const role of Object.keys(ROLE_MATRIX) as (keyof typeof ROLE_MATRIX)[]) {
      expect(ROLE_MATRIX[role].includes('projects.missions'), role).toBe(ROLE_MATRIX[role].includes('projects.file'))
    }
    expect(SQL).toContain("('projects.file', 'projects.missions');")
    expect(SQL).toContain("insert into notification_routes (kind, permission_code) values ('staff.mission', 'projects.missions')")
  })

  it('الفريق بالعلامة، والمعماري بحسابو، كلّ عملية من أوّلها', () => {
    for (const name of ['createMissionAction', 'shareMissionDocumentsAction', 'decideMissionAction']) expect(bodyOf(ACTIONS, name), name).toContain("await requireStaff(locale, 'projects.missions')")
    for (const name of ['offerMissionAction', 'declineMissionAction', 'uploadMissionDocumentAction', 'deliverMissionAction']) expect(bodyOf(ACTIONS, name), name).toContain('const session = await requireSupplier(locale)')
    // مهامو هو برك: كلّ قراءة للمعماري بمعرّفو
    expect(QUERIES).toContain(".eq('ref', ref).eq('supplier_id', supplierId)")
    expect(ACTIONS).toContain('getPartnerMission(session.supplierId, ref)')
  })

  it('«ما يدخلش لملفات مشاريع أخرى»: وثيقة اختارها الفريق لمهمة متاعو، ولّا رفعها هو', () => {
    const branch = ROUTE.slice(ROUTE.indexOf("if (kind === 'project')"))
    expect(branch).toContain('partnerMaySeeDocument(session.supplierId, id)')
    const body = QUERIES.slice(QUERIES.indexOf('export async function partnerMaySeeDocument'))
    expect(body).toContain(".eq('architect_missions.supplier_id', supplierId)")
    // الفريق يختار من وثائق نفس المشروع، موش من خدمة المعماري
    expect(bodyOf(ACTIONS, 'shareMissionDocumentsAction')).toContain(".eq('project_id', mission.project_id).is('mission_id', null)")
  })

  it('المعماري ما يشوفش ما يخصّ الحريف: لا اسم المشروع، لا الهاتف، لا العقد', () => {
    expect(QUERIES).toContain('export const partnerView = (p: TeamProject): MissionProject => ({')
    expect(PARTNER_PAGE).toContain('const project = full ? partnerView(full) : null')
    expect(PARTNER_PAGE).not.toMatch(/full\.name|client_name|client_phone|contract_amount/)
  })

  it('الإشعارات داخل المنصّة برك، والقائمة للمعماري وحدو', () => {
    expect(ACTIONS).not.toMatch(/sendEmail|queue_email|sendSms|winsms/i)
    expect(SQL).toContain("'partner.mission', 'staff.mission'")
    // V4 (07/12/2026): missions are a tab of the «Requests» door, for architects; order F: that door is «مشاريعي»
    expect(PORTAL).toContain('`${base}/missions`, `${base}/clients`]')
    expect(read('components/espaces/partner/RequestsTabs.tsx')).toContain("{ href: `${base}/missions`, label: r.missions")
    // المهام تحت باب «طلبات الحرفاء» (P4، 07/12/2026): تبويب للمعماري وحدو (lib/esp-partenaire.ts)
    expect(requestTabKeys('architect')).toContain('missions')
    expect(requestTabKeys('supplier')).not.toContain('missions')
    expect(REQUEST_TAB_PATH.missions).toBe('/missions')
    for (const d of [ar, fr]) {
      const k = d.notify.kinds as Record<string, string>
      for (const key of ['mission_sent', 'mission_accepted', 'mission_refused', 'mission_done', 'mission_returned', 'mission_cancelled', 'mission_staff_offer', 'mission_staff_declined', 'mission_staff_delivered']) expect(k[key], key).toBeTruthy()
    }
  })

  it('العرض يتحسب كامل في القاعدة، والرفض والترجيع والإلغاء بسبب', () => {
    expect(SQL).toContain("constraint architect_missions_offer_complete check (status in ('sent', 'declined', 'cancelled') or (offer_due is not null and offer_fee_ht is not null and offered_at is not null))")
    expect(bodyOf(ACTIONS, 'decideMissionAction')).toContain("if ((step === 'refuse' || step === 'return' || step === 'cancel') && !note)")
    expect(bodyOf(ACTIONS, 'declineMissionAction')).toContain("if (!note) redirect(withFlash(page, 'err', 'mission_note'))")
    expect(bodyOf(ACTIONS, 'deliverMissionAction')).toContain("if (!count) redirect(withFlash(page, 'err', 'mission_no_document'))")
  })
})
