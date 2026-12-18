import 'server-only'
import { randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { audit } from '@/lib/audit'
import type { Session } from '@/lib/auth'
import { sendDraftWithRequest } from '@/lib/board-draft'
import { phoneAlias } from '@/lib/citizens'
import { cleanEstimateChoices, isEstimateKey, publicStage } from '@/lib/journey'
import { openWith, sealWith } from '@/lib/meta-core'
import { openSessionFor } from '@/lib/phone-login'
import { choicesFrom, runSimulation, storeSimulation, type SimulationRun } from '@/lib/simulator-data'
import { sb } from '@/lib/supabase'
import { parseWantedStart } from '@/lib/wanted-start'

/**
 * «ابعثلنا» من التقدير، بلا كلمة سرّ (V4، صاحب المشروع 07/12/2026: «Yes, no password»).
 *
 * الزائر يكتب اسمو، رقمو وولايتو في الورقة فوق التقدير، والمطلب يتفتح في نفس اللحظة:
 *   - الأكواد محلولة: الكود يثبت الرقم، والحساب (جديد ولّا متاعو) يتحلّ بعدو — signInByPhone كيما الباب.
 *     بين الطلب والكود، التقدير والولاية يقعدو في كوكي مشفّرة مربوطة بطلب الكود (كيما lib/door-signup.ts).
 *   - الأكواد مسكّرة: رقم جديد يتفتحلو حساب بكلمة سرّ عشوائية ما يعرفها حدّ، ويختار كلمتو من «معطياتي» إن حبّ؛
 *     رقم عندو ملفّ: «ادخل» — بلا كود ما فمّا شيء يثبت إنّو متاعو (نفس قاعدة citizenSignupAction).
 * الدار تتحسب هنا من جديد من مدخلاتها — حتّى مجموع ما يتصدّق من المتصفّح.
 */

/** مدخلات التقدير كما يكتبها المحاكي: النوع، المساحة، الطوابق، المرحلة، الطريقة، و`h_…` / `opt_…` */
export const ESTIMATE_FIELDS = ['type', 'area', 'floors', 'stage', 'method'] as const
const MAX_INPUTS = 80

export type EstimateInputs = Record<string, string>
export type EstimateRun = Extract<SimulationRun, { ok: true }>

export function estimateInputs(source: FormData | URLSearchParams): EstimateInputs {
  const out: EstimateInputs = {}
  for (const [key, value] of source.entries()) {
    if (Object.keys(out).length >= MAX_INPUTS) break
    if (typeof value !== 'string') continue
    if ((ESTIMATE_FIELDS as readonly string[]).includes(key) || isEstimateKey(key)) out[key] = value.slice(0, 200)
  }
  return out
}

export function runEstimate(inputs: EstimateInputs): Promise<SimulationRun> {
  return runSimulation({ type: inputs.type ?? null, stage: inputs.stage ?? null, area: inputs.area ?? null, floors: inputs.floors ?? null, choices: choicesFrom(inputs), method: inputs.method ?? null, normalOnly: true })
}

export async function governorateExists(code: string): Promise<boolean> {
  if (!code) return false
  const { data } = await sb().from('governorates').select('code').eq('code', code).maybeSingle()
  return Boolean(data)
}

export async function governorateOf(citizenId: string): Promise<string> {
  const { data } = await sb().from('citizens').select('governorate_code').eq('id', citizenId).maybeSingle()
  return (data?.governorate_code as string | null | undefined) ?? ''
}

// ───────────────────────────────────────────────── بين الطلب والكود

const COOKIE = 'labina-send'
const TTL_SECONDS = 15 * 60
const rawKey = (): string => (process.env.DOOR_COOKIE_SECRET ?? process.env.SUPABASE_SECRET_KEY ?? '').trim()
const secret = (): string => {
  const key = rawKey()
  if (!key) throw new Error('DOOR_COOKIE_SECRET or SUPABASE_SECRET_KEY is required')
  return `estimate-send:${key}`
}

export type PendingSend = { codeId: string; governorate: string; wantedStart: string; inputs: EstimateInputs }

export async function keepPendingSend(value: PendingSend): Promise<void> {
  ;(await cookies()).set(COOKIE, sealWith(secret(), JSON.stringify(value)), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: TTL_SECONDS,
  })
}

/** ما تكتب مع طلب الكود هذا بالضبط، ولّا لا شيء */
export async function readPendingSend(codeId: string): Promise<PendingSend | null> {
  if (!rawKey()) return null
  const raw = (await cookies()).get(COOKIE)?.value
  if (!raw) return null
  const opened = openWith(secret(), raw)
  if (!opened) return null
  try {
    const v = JSON.parse(opened) as Partial<PendingSend>
    if (v.codeId !== codeId || typeof v.governorate !== 'string' || !v.inputs || typeof v.inputs !== 'object') return null
    const inputs: EstimateInputs = {}
    for (const [key, value] of Object.entries(v.inputs)) if (typeof value === 'string') inputs[key] = value
    return { codeId, governorate: v.governorate, wantedStart: typeof v.wantedStart === 'string' ? v.wantedStart : '', inputs }
  } catch {
    return null
  }
}

export async function clearPendingSend(): Promise<void> {
  ;(await cookies()).delete(COOKIE)
}

// ───────────────────────────────────────────────── الحساب بلا كلمة سرّ (الأكواد مسكّرة)

export type OpenedCitizen = { ok: true; userId: string; citizenId: string } | { ok: false; error: 'phone_known' | 'generic' }

export async function openPasswordlessCitizen(input: { fullName: string; phone: string; governorate: string; locale: string }): Promise<OpenedCitizen> {
  // رقم عندو ملفّ (بحساب ولّا بلا حساب): «ادخل» — ما يتربطش ملفّ موجود من هنا بلا كود
  const { data: existing } = await sb().from('citizens').select('id').eq('phone', input.phone).maybeSingle()
  if (existing) return { ok: false, error: 'phone_known' }

  // كلمة سرّ عشوائية ما يشوفها حدّ: صاحبها يختار كلمتو من «معطياتي»، ولّا يرجع بـ«نسيت كلمة السرّ؟»
  const { data: made, error } = await sb().auth.admin.createUser({ email: phoneAlias(input.phone), password: randomBytes(32).toString('base64url'), email_confirm: true })
  // الرقم عندو حساب (شريك ولّا حساب قديم بنفس الرقم): نفس الجواب
  if (error || !made.user) return { ok: false, error: 'phone_known' }
  const userId = made.user.id
  const fullName = input.fullName.slice(0, 120)

  const { error: profileError } = await sb().from('users').insert({ id: userId, kind: 'citizen', full_name: fullName, phone: input.phone, locale: input.locale === 'fr' ? 'fr' : 'ar' })
  const { data: role } = profileError ? { data: null } : await sb().from('roles').select('id').eq('code', 'citoyen').maybeSingle()
  const { error: roleError } = role ? await sb().from('user_roles').insert({ user_id: userId, role_id: role.id }) : { error: new Error('no role') }
  if (profileError || roleError) {
    await sb().auth.admin.deleteUser(userId)
    return { ok: false, error: 'generic' }
  }
  const { data: citizen, error: citizenError } = await sb()
    .from('citizens')
    .insert({ user_id: userId, full_name: fullName, phone: input.phone, email: null, governorate_code: input.governorate, created_by: userId })
    .select('id, ref')
    .single()
  if (citizenError || !citizen) {
    await sb().auth.admin.deleteUser(userId)
    return { ok: false, error: 'generic' }
  }
  await audit({ userId, fullName }, 'citizen.signup', 'citizen', citizen.id as string, { after: { ref: citizen.ref, by: 'estimate', password: false } })

  // الجلسة: رمز دخول لمرّة واحدة يولّدو الخادم لحسابو هو (نفس الباب متاع الكود)
  if (!(await openSessionFor(phoneAlias(input.phone)))) return { ok: false, error: 'generic' }
  return { ok: true, userId, citizenId: citizen.id as string }
}

// ───────────────────────────────────────────────── المطلب

/**
 * المطلب من التقدير، كيما depositRequestAction بالضبط: التقدير يتحفظ في ملفّو ويتربط، الطوابق، الشهر،
 * واللوحة تتجمّد بقطعها ورقم المطلب. كلّ كتابة مربوطة بملفّو هو. يرجع رقم المطلب ولّا null.
 */
export async function createEstimateRequest(
  actor: Pick<Session, 'userId' | 'fullName'>,
  citizenId: string,
  run: EstimateRun,
  input: { governorate: string; wantedStart: string; inputs: EstimateInputs },
): Promise<string | null> {
  const estimateId = await storeSimulation(citizenId, run)
  if (!estimateId) return null
  const { data, error } = await sb().rpc('create_housing_request', {
    p_citizen: citizenId,
    p_type: run.type,
    p_gov: input.governorate,
    p_area: run.input.area,
    p_level: null,
    p_description: null,
    p_actor: actor.userId,
  })
  if (error || !data) return null
  const requestId = String(data)
  const wanted = parseWantedStart(input.wantedStart)
  await sb()
    .from('housing_requests')
    .update({ simulation_id: estimateId, floors: run.input.floors, ...(wanted ? { wanted_start: wanted } : {}) })
    .eq('id', requestId)
    .eq('citizen_id', citizenId)

  const stage = publicStage(run.stage)
  const sent = await sendDraftWithRequest(citizenId, requestId, {
    housing_type: run.type,
    area_m2: run.input.area,
    floors: run.input.floors,
    construction_method: run.method?.code ?? null,
    completion_stage: stage,
    estimate_choices: stage ? cleanEstimateChoices(input.inputs) : null,
  })
  if (sent) await audit(actor, 'board.send', 'client_project', sent.projectId, { after: { request: requestId, choices: sent.lines, from: 'estimate' } })
  await audit(actor, 'request.deposit', 'housing_request', requestId, { after: { from: 'estimate_sheet' } })
  return requestId
}
