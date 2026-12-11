import 'server-only'
import { isCommercialOnly, type AgentEntry, type BoardEvent, type BoardRow } from '@/lib/prospection-board'
import { STAFF_ROLES } from '@/lib/rbac'
import { sb } from '@/lib/supabase'

/**
 * قراية لوحة «Prospection» (10/12/2026): البطاقات والسجلّ متاعها. قراية برك — ما تكتب حتّى شيء.
 * الكتابة (زيارة، باك، شركة جديدة) تقعد في باب «عرض الشركات» (lib/actions/taches.ts).
 */

const ROW = 'id, ref, company_name, trade, phone, governorate_code, status, owner_id, next_step_on, postponed_until, stage_changed_at, created_at'

/** بداية نهار في تونس (UTC+1، بلا ساعة صيفية) */
export const tunisDayStart = (day: string): string => `${day}T00:00:00+01:00`

/** البطاقات اللي يشوفها: متاع عون (`owner`) ولّا الكلّ (null). الـ5000 = سقف أمان، القائمة اليوم أقلّ بكثير */
export async function getBoardRows(owner: string | null): Promise<BoardRow[]> {
  let q = sb().from('partner_prospects').select(ROW)
  if (owner) q = q.eq('owner_id', owner)
  const { data } = await q.order('created_at', { ascending: true }).limit(5000)
  return (data ?? []) as BoardRow[]
}

/**
 * السجلّ من نهار `since`: الزيارات وتبديلات المرحلة، للفريق الكلّ. الفرز على عون واحد يصير في `figuresOf`
 * (lib/prospection-board.ts) — قائمة بطاقاتو في الرابط تولّي طويلة برشا، والسجلّ متاع شهر صغير.
 */
export async function getBoardEvents(since: string): Promise<BoardEvent[]> {
  const { data } = await sb()
    .from('partner_prospect_contacts')
    .select('prospect_id, kind, stage_from, stage_to, created_by, created_at')
    .in('kind', ['visit', 'stage'])
    .gte('created_at', tunisDayStart(since))
    .order('created_at', { ascending: true })
    .limit(5000)
  return (data ?? []) as BoardEvent[]
}

/**
 * وين يدخل الموظّف بعد الدخول (10/12/2026، Saif: «كي يدخل العون التجاري يوصل ديراكت للصفحة هذي»): حساب أدوارو
 * في الفريق الكلّ «عون تجاري» ← اللوحة؛ غيرو ← «توّا» كيما ديما. «توّا» يقعد في القائمة متاعو.
 */
export async function staffStart(userId: string, locale: string): Promise<string> {
  const { data } = await sb().from('user_roles').select('roles(code)').eq('user_id', userId)
  const codes = ((data ?? []) as unknown as { roles: { code: string } | null }[]).map((r) => r.roles?.code ?? '').filter((c) => (STAFF_ROLES as readonly string[]).includes(c))
  return isCommercialOnly(codes) ? `/${locale}/admin/prospection` : `/${locale}/admin`
}

/** صفحة العون (11/12/2026): كلّ اللي كتبو في سجلّ البطاقات من نهار `since`، الأحدث الأوّل. 500 = سقف شهر واسع */
export async function getAgentEntries(userId: string, since: string): Promise<AgentEntry[]> {
  const { data } = await sb()
    .from('partner_prospect_contacts')
    .select('prospect_id, kind, outcome, stage_from, stage_to, note, created_by, created_at')
    .eq('created_by', userId)
    .gte('created_at', tunisDayStart(since))
    .order('created_at', { ascending: false })
    .limit(500)
  return (data ?? []) as AgentEntry[]
}
