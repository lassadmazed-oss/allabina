'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { getSession, requireStaff } from '@/lib/auth'
import { normalizePhone } from '@/lib/citizens'
import { CONSULT_PER_HOUR, consultQuery, isConsultStage, isConsultStart, isConsultStatus, type ConsultEstimate } from '@/lib/consultation'
import { str, withFlash } from '@/lib/form'
import { takeFormSlot } from '@/lib/form-limits'
import { toLocale } from '@/lib/i18n'
import { choicesFrom, getSimulatorConfig, runQuery, runSimulation } from '@/lib/simulator-data'
import { sb } from '@/lib/supabase'
import { humanCheck } from '@/lib/turnstile'
import { CLOTURE_LENGTH } from '@/lib/work-kinds'

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)

/** التقدير من جديد في الخادم، من مدخلات الحاسبة اللي جات مع الطلب — ولّا null كان ما يتحسبش */
async function estimateOf(query: string): Promise<ConsultEstimate | null> {
  if (query === '') return null
  const sp = Object.fromEntries(new URLSearchParams(query))
  const run = await runSimulation({ type: sp.type, stage: sp.stage, area: sp.area, floors: sp.floors, choices: choicesFrom(sp), method: sp.method ?? '', wayWalls: true })
  if (!run.ok) return null
  const config = await getSimulatorConfig()
  const q = new URLSearchParams({ kind: 'construction', type: run.type, area: String(run.input.area), floors: String(run.input.floors), stage: run.stage })
  if (run.method) q.set('method', run.method.code)
  for (const [key, value] of runQuery(run)) q.set(key, value)
  const snap = run.result.hasiba ?? null
  return {
    type: run.type,
    area: run.input.area,
    floors: run.input.floors,
    stage: run.stage,
    method: run.method?.code ?? null,
    wilaya: snap?.wilaya ?? null,
    region: snap?.region.code ?? null,
    low: run.result.low,
    high: run.result.high,
    tax_mode: config.settings.tax_mode,
    query: q.toString(),
  }
}

/**
 * «احجز استشارة» (05/12/2026): الاسم، الرقم، وين وصل ووقتاش يبدا، والتقدير كيما تحسبو الحاسبة. نفس حماية طلبات
 * الشركاء: خانة خفيّة للروبوت، حدّ للرقم في الساعة (يشوف «وصل» وما يتسجّلش)، Turnstile، وحدّ الجهاز والنهار.
 * ما يتبعث للزائر حتّى SMS ولا إيميل؛ الفريق يتبلّغ بالجرس (الترحيل 20270325090000).
 */
export async function bookConsultationAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const query = consultQuery(str(form, 'q'))
  const page = `/${locale}/simulateur/consultation${query ? `?${query}` : ''}`
  const fail = (code: string): string => `${withFlash(page, 'err', code)}#consult-form`
  const done = withFlash(page, 'ok', 'consult_booked')

  const name = str(form, 'full_name')
  const phone = normalizePhone(str(form, 'phone'))
  const stage = str(form, 'project_stage')
  const start = str(form, 'start_when')
  if (name.length < 2) redirect(fail('citizen_name'))
  if (!phone) redirect(fail('phone_invalid'))
  if (!isConsultStage(stage)) redirect(fail('consult_stage'))
  if (!isConsultStart(start)) redirect(fail('consult_start'))
  if (str(form, 'company_url') !== '') redirect(done)

  const since = new Date(Date.now() - 3600_000).toISOString()
  const { count } = await sb().from('consultation_requests').select('id', { count: 'exact', head: true }).eq('phone', phone).gte('created_at', since)
  if ((count ?? 0) >= CONSULT_PER_HOUR) redirect(done)
  if (!(await humanCheck(form))) redirect(fail('human_check'))
  const slot = await takeFormSlot('consultation')
  if (slot !== 'ok') redirect(fail(slot === 'busy' ? 'form_busy' : 'form_too_many'))

  const session = await getSession()
  const estimate = await estimateOf(query)
  const { error } = await sb()
    .from('consultation_requests')
    .insert({
      full_name: name.slice(0, 120),
      phone,
      project_stage: stage,
      start_when: start,
      estimate,
      citizen_id: session?.citizenId ?? null,
      locale,
    })
  if (error) redirect(fail('generic'))
  redirect(done)
}

export type CallMeAnswer = { ok: true } | { ok: false; error: 'name' | 'phone' | 'human' | 'busy' | 'generic' }

/**
 * «كلّموني» تحت السوم (سيف 28/12/2026): اسم ورقم برك، بلا حساب وبلا كود. يولّي سطر في «طلبات الاستشارة»
 * (source call_me) ومعاه التقدير كيما يتحسب في الخادم؛ القاعدة تبلّغ الفريق بالجرس وبالإيميل (الترحيل 20270519090000).
 * نفس حماية «احجز استشارة». ما يتبعث للزائر حتّى SMS ولا إيميل. الجواب يرجع في مكانو: الصفحة ما تتبدّلش.
 */
export async function askCallAction(form: FormData): Promise<CallMeAnswer> {
  const locale = toLocale(form.get('locale'))
  const name = str(form, 'full_name')
  const phone = normalizePhone(str(form, 'phone'))
  if (name.length < 2) return { ok: false, error: 'name' }
  if (!phone) return { ok: false, error: 'phone' }
  // روبو عمّر الخانة الخفيّة: «وصل»، وما يتسجّل شيء
  if (str(form, 'company_url') !== '') return { ok: true }

  const since = new Date(Date.now() - 3600_000).toISOString()
  const { count } = await sb().from('consultation_requests').select('id', { count: 'exact', head: true }).eq('phone', phone).gte('created_at', since)
  if ((count ?? 0) >= CONSULT_PER_HOUR) return { ok: true }
  if (!(await humanCheck(form))) return { ok: false, error: 'human' }
  if ((await takeFormSlot('call_me')) !== 'ok') return { ok: false, error: 'busy' }

  const raw = str(form, 'q').slice(0, 2000)
  const asked = new URLSearchParams(raw)
  const ml = Number(asked.get('ml'))
  const fence = asked.get('kind') === 'cloture' && ml >= CLOTURE_LENGTH.min && ml <= CLOTURE_LENGTH.max ? { kind: 'cloture', ml } : null
  const session = await getSession()
  const { error } = await sb()
    .from('consultation_requests')
    .insert({
      full_name: name.slice(0, 120),
      phone,
      source: 'call_me',
      estimate: fence ?? (await estimateOf(consultQuery(raw))),
      citizen_id: session?.citizenId ?? null,
      locale,
    })
  if (error) {
    console.error(`[call_me] ${error.code}`)
    return { ok: false, error: 'generic' }
  }
  return { ok: true }
}

/** «كلّمناه» · «سكّر الطلب» · «رجّعو جديد» — للّي يتبعو المطالب. حتّى طلب ما يتمحى */
export async function setConsultationStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const session = await requireStaff(locale, 'citizens.requests')
  const id = str(form, 'id')
  const status = str(form, 'status')
  const list = `/${locale}/admin/consultations`
  if (!isUuid(id)) redirect(list)
  const page = `${list}/${id}`
  if (!isConsultStatus(status)) redirect(withFlash(page, 'err', 'generic'))
  const { data: before } = await sb().from('consultation_requests').select('status').eq('id', id).maybeSingle()
  if (!before) redirect(list)
  const { error } = await sb()
    .from('consultation_requests')
    .update({ status, handled_by: session.userId, handled_at: new Date().toISOString() })
    .eq('id', id)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(session, 'consultation.status', 'consultation_request', id, { before: { status: before.status }, after: { status } })
  redirect(withFlash(page, 'ok', 'consult_status'))
}
