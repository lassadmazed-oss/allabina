import 'server-only'
import { randomBytes } from 'node:crypto'
import { cancelCodes } from '@/lib/account-codes'
import { audit } from '@/lib/audit'
import { phoneAlias } from '@/lib/citizens'
import { authClient, sb } from '@/lib/supabase'
import { markSignedIn } from '@/lib/signed-in-hint'

/**
 * الدخول بالرقم بعد التثبّت بالكود — «يولّي عنده كونت … من أوّل لحظة» (23/11/2026).
 *
 * الكود أثبت أنّ الكاتب صاحب الرقم، فـ:
 *   - رقم جديد: يُفتح حسابه وملفّه باسمه (بلا كلمة سرّ يختارها: الرقم والكود هما المفتاح).
 *   - رقم له ملفّ فتحته الإدارة بلا حساب: يُفتح حسابه ويُربط بملفّه — ما كان يلزمه رمز يمليه عون.
 *   - رقم له حساب ثبت رقمه قبل بكود: يدخل. اسمه وملفّه لا يُمسّان بما كتبه الآن.
 *   - رقم له حساب **ما ثبتش رقمه قبل** (تفتح بكلمة سرّ، ولّا الفريق بدّل الرقم): هذا أوّل دليل إنّو
 *     الرقم متاعه، والحساب يرجعلو هو وحدو — `takeBack` أسفله (السيكيوريتي، 24/11/2026).
 * الجلسة تُفتح على عميل الجلسة (authClient) برمز دخول يولّده الخادم لحسابه هو.
 */

export type PhoneLogin = { ok: true; citizenId: string; created: boolean; emailRemoved: boolean } | { ok: false; error: 'suspended' | 'team' | 'generic' }

/**
 * أوّل مرّة يثبت فيها الرقم بكود على حساب موجود. أيّ واحد ينجّم يفتح حساب بكلمة سرّ برقم موش متاعو؛
 * كي يدخل صاحب الرقم بالكود، كلّ ما خلّاه الأوّل يتسكّر قبل ما تتحلّ الجلسة:
 *   - كلمة السرّ تتبدّل بكلمة عشوائية ما يعرفها حدّ — وهذا يُسقط كلّ الجلسات المفتوحة على الحساب
 *     (جُرّب على القاعدة المحلّية: الجلسة القديمة وتجديدها وكلمة السرّ القديمة يترفضو)؛
 *   - الأجهزة المعروفة تتنسى (ما عادش «جهاز دخل قبل» يبعث رمز لإيميل جديد)، والرموز اللي ما تستعملتش تبطل؛
 *   - الإيميل المكتوب قبل ما يثبت الرقم يتنحّى: رمز الاسترجاع يمشيلو وحدو، فما يتخلّاش لغيره. صاحبه يزيدو من «معطياتي».
 * والرقم يتسجّل ثابت. `emailRemoved`: الإيميل تنحّى، ويتقالو. أيّ خطأ يوقف الدخول.
 */
export async function takeBack(userId: string, citizenId: string): Promise<{ ok: boolean; emailRemoved: boolean }> {
  const { error } = await sb().auth.admin.updateUserById(userId, { password: randomBytes(32).toString('base64url') })
  if (error) return { ok: false, emailRemoved: false }
  await sb().from('citizen_devices').delete().eq('citizen_id', citizenId)
  await cancelCodes(citizenId)
  const { data: before } = await sb().from('citizens').select('email, full_name').eq('id', citizenId).maybeSingle()
  const emailRemoved = Boolean(before?.email)
  const { error: saveError } = await sb().from('citizens').update({ phone_verified_at: new Date().toISOString(), ...(emailRemoved ? { email: null } : {}) }).eq('id', citizenId)
  if (saveError) return { ok: false, emailRemoved: false }
  // السجلّ يشهد بما صار، بلا الإيميل نفسه
  await audit({ userId, fullName: (before?.full_name as string | undefined) ?? '' }, 'citizen.phone_proven', 'citizen', citizenId, { after: { password_reset: true, devices_forgotten: true, email_removed: emailRemoved } })
  return { ok: true, emailRemoved }
}

/**
 * Is this number known: a client file (with or without an account) or an account carries it? An e-mailed code
 * (14/12/2026) is only for a number nobody has yet. Server-only on purpose: never a server action (it would tell anyone
 * which numbers have an account).
 */
export async function phoneKnown(phone: string): Promise<boolean> {
  const [{ data: file }, { data: user }] = await Promise.all([
    sb().from('citizens').select('id').eq('phone', phone).limit(1).maybeSingle(),
    sb().from('users').select('id').eq('phone', phone).limit(1).maybeSingle(),
  ])
  return Boolean(file || user)
}

/**
 * `proof` (14/12/2026): what the code proved. `sms` = the phone (as always). `email` = only the mailbox typed with a NEW
 * number: a number that has a file by now is refused (never someone else's account through an e-mail), and the new
 * file keeps its phone unproven (phone_verified_at null) — the day the owner of that number signs in with an SMS code,
 * `takeBack` gives the account to them.
 */
export async function signInByPhone(input: { phone: string; fullName: string | null; email: string | null; locale: string; proof?: 'sms' | 'email' }): Promise<PhoneLogin> {
  const proof = input.proof ?? 'sms'
  if (proof === 'email' && (await phoneKnown(input.phone))) return { ok: false, error: 'generic' }
  const { data: existing } = await sb().from('citizens').select('id, user_id, full_name, phone_verified_at').eq('phone', input.phone).maybeSingle()
  let citizenId = (existing?.id as string | undefined) ?? null
  let userId = (existing?.user_id as string | null | undefined) ?? null
  let created = false
  let emailRemoved = false

  if (userId) {
    const { data: profile } = await sb().from('users').select('kind, status').eq('id', userId).maybeSingle()
    if (!profile || profile.status !== 'active') return { ok: false, error: 'suspended' }
    // الحساب الواحد (26/11/2026): شركة تسجّلت بالرقم (نوعها «مزوّد») تدخل بالكود كيما الحريف — كان الحساب
    // يتحلّ بنفس الرقم هذا. حساب يتحلّ بإيميل (فريق، شريك قديم) ما يتحلّش بكود على رقم كتبو في ملفّو
    if (profile.kind !== 'citizen') {
      // a team account logs in with its number and password (the code is for clients): it is not stopped, say so (08/12/2026)
      if (profile.kind === 'staff') return { ok: false, error: 'team' }
      const { data: auth } = await sb().auth.admin.getUserById(userId)
      if (auth.user?.email !== phoneAlias(input.phone)) return { ok: false, error: 'suspended' }
    }
    if (!existing?.phone_verified_at && citizenId) {
      const back = await takeBack(userId, citizenId)
      if (!back.ok) return { ok: false, error: 'generic' }
      emailRemoved = back.emailRemoved
    }
  } else {
    const fullName = ((existing?.full_name as string | undefined) ?? input.fullName ?? '').trim().slice(0, 120)
    if (fullName.length < 2) return { ok: false, error: 'generic' }
    // كلمة سرّ عشوائية لا يراها أحد: الحساب يُفتح بالكود، وصاحبه يختار كلمة من «معطياتي» إن أحبّ
    const { data: made, error } = await sb().auth.admin.createUser({ email: phoneAlias(input.phone), password: randomBytes(32).toString('base64url'), email_confirm: true })
    if (error || !made.user) return { ok: false, error: 'generic' }
    userId = made.user.id
    const { error: profileError } = await sb().from('users').insert({ id: userId, kind: 'citizen', full_name: fullName, phone: input.phone, locale: input.locale === 'fr' ? 'fr' : 'ar' })
    const { data: role } = profileError ? { data: null } : await sb().from('roles').select('id').eq('code', 'citoyen').maybeSingle()
    const { error: roleError } = role ? await sb().from('user_roles').insert({ user_id: userId, role_id: role.id }) : { error: new Error('no role') }
    if (profileError || roleError) {
      await sb().auth.admin.deleteUser(userId)
      return { ok: false, error: 'generic' }
    }
    if (citizenId) {
      // ملفّ فتحته الإدارة: يُربط بحسابه — إن لم يسبقنا إليه طلب آخر
      const { data: linked } = await sb().from('citizens').update({ user_id: userId, phone_verified_at: new Date().toISOString() }).eq('id', citizenId).is('user_id', null).select('id').maybeSingle()
      if (!linked) {
        await sb().auth.admin.deleteUser(userId)
        return { ok: false, error: 'generic' }
      }
    } else {
      const { data: citizen, error: citizenError } = await sb()
        .from('citizens')
        .insert({ user_id: userId, full_name: fullName, phone: input.phone, email: input.email, created_by: userId, phone_verified_at: proof === 'sms' ? new Date().toISOString() : null })
        .select('id, ref')
        .single()
      if (citizenError || !citizen) {
        await sb().auth.admin.deleteUser(userId)
        return { ok: false, error: 'generic' }
      }
      citizenId = citizen.id as string
      created = true
      await audit({ userId, fullName }, 'citizen.signup', 'citizen', citizenId, { after: { ref: citizen.ref, by: proof } })
    }
  }

  // الجلسة: رمز دخول لمرّة واحدة يولّده الخادم لحسابه، ويُستهلك حالاً على عميل الجلسة (الكعكات)
  const { data: link, error: linkError } = await sb().auth.admin.generateLink({ type: 'magiclink', email: phoneAlias(input.phone) })
  const token = link?.properties?.hashed_token
  if (linkError || !token) return { ok: false, error: 'generic' }
  const client = await authClient()
  const { error: sessionError } = await client.auth.verifyOtp({ token_hash: token, type: 'magiclink' })
  if (sessionError || !citizenId) return { ok: false, error: 'generic' }
  await markSignedIn()
  return { ok: true, citizenId, created, emailRemoved }
}

/**
 * نفس الجلسة لشريك ضغط على رابط تأكيد إيميلو (24/11/2026): الرابط أثبت إنّو صاحب الإيميل، فرمز دخول
 * لمرّة واحدة يولّدو الخادم لحسابو هو — بلا ما يكتب كلمة السرّ. هنا، في نفس المكان اللي تتحلّ فيه جلسة
 * الكود، باش يبقى الباب واحد.
 */
export async function openSessionFor(loginEmail: string): Promise<boolean> {
  const { data: link, error } = await sb().auth.admin.generateLink({ type: 'magiclink', email: loginEmail })
  const token = link?.properties?.hashed_token
  if (error || !token) return false
  const client = await authClient()
  const { error: sessionError } = await client.auth.verifyOtp({ token_hash: token, type: 'magiclink' })
  if (!sessionError) await markSignedIn()
  return !sessionError
}

/**
 * «أنشئ حسابك» على طريقة مزاد (03/12/2026): الحساب الجديد ياخذ كلمة السرّ اللي اختارها قبل الكود. تبديل كلمة السرّ
 * يسكّر الجلسات المحلولة، فالجلسة تتحلّ من جديد بالكلمة الجديدة — يقعد داخل كيما بعد الكود.
 */
export async function setFirstPassword(userId: string, phone: string, password: string): Promise<boolean> {
  const { error } = await sb().auth.admin.updateUserById(userId, { password })
  if (error) {
    console.error('door signup password', error.message)
    return false
  }
  const client = await authClient()
  const { error: sessionError } = await client.auth.signInWithPassword({ email: phoneAlias(phone), password })
  if (sessionError) console.error('door signup session', sessionError.message)
  if (!sessionError) await markSignedIn()
  return !sessionError
}
