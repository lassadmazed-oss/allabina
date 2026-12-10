'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireSession } from '@/lib/auth'
import { adoptVisitorBasket } from '@/lib/board-draft'
import { normalizePhone, phoneOfAlias } from '@/lib/citizens'
import { signupEmailError } from '@/lib/email-check'
import { EMAIL_MAX, citizenNext, str, withFlash } from '@/lib/form'
import { takeFormSlot } from '@/lib/form-limits'
import { toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

/**
 * «افتح فضاء الحريف» وهو داخل بحسابو (الحساب الواحد، الدفعة الثانية، 26/11/2026): شريك ولّا عضو فريق ما عندوش
 * ملفّ حريف ما يتقالوش «اخرج وادخل بحساب حريف» — ملفّ الحريف يتحلّ في نفس الحساب، ويرجع للشاشة اللي كان يقصدها.
 *
 * - حساب يدخل بالرقم: الملفّ بنفس الرقم، موش رقم آخر (الرقم يجي من الحساب، موش من الاستمارة).
 * - حساب يدخل بالإيميل: يكتب رقمو. رقم عندو ملفّ حريف (بحساب ولّا بلا حساب) ما يتربطش من هنا — بلا SMS ما
 *   فمّا حتّى دليل إنّو متاعو (نفس قاعدة تسجيل الحريف).
 * حساب واحد = ملفّ واحد (citizens.user_id unique).
 */

export type ClientLinkState = {
  error?: 'citizen_name' | 'phone_invalid' | 'phone_known' | 'zone_required' | 'email_required' | 'email_invalid' | 'form_too_many' | 'form_busy' | 'generic'
  values?: { fullName: string; phone: string; governorate: string; email: string }
}

export async function openClientSpaceAction(_prev: ClientLinkState, form: FormData): Promise<ClientLinkState> {
  const locale = toLocale(form.get('locale'))
  // أيّ حساب داخل (شريك، فريق): خرج في الأثناء؟ يمشي لصفحة الدخول
  const session = await requireSession(locale)
  const next = citizenNext(str(form, 'next'), locale)
  // عندو ملفّ من قبل: يمشي للشاشة اللي يقصدها
  if (session.citizenId) redirect(next)

  const values = {
    fullName: str(form, 'full_name').slice(0, 120),
    phone: str(form, 'phone').slice(0, 30),
    governorate: str(form, 'governorate_code').slice(0, 10),
    email: str(form, 'email').slice(0, EMAIL_MAX + 1).toLowerCase(),
  }
  // الرقم اللي يدخل بيه الحساب، إن كان حساب بالرقم — يغلب على ما تكتب في الاستمارة
  const { data: auth } = await sb().auth.admin.getUserById(session.userId)
  const phone = phoneOfAlias(auth.user?.email) ?? normalizePhone(values.phone)

  if (values.fullName.length < 2) return { error: 'citizen_name', values }
  if (!phone) return { error: 'phone_invalid', values }
  if (!values.governorate) return { error: 'zone_required', values }
  // the e-mail is required (owner 10/12/2026: «make it NECESSARY, even at the account creation phase»)
  const mailError = signupEmailError(values.email)
  if (mailError) return { error: mailError, values }
  // خانة ما يشوفهاش حدّ: روبوت (نفس قفل تسجيل الحريف)، ونفس الحدّ
  if (str(form, 'company_url') !== '') return { error: 'generic', values }
  const slot = await takeFormSlot('citizen_signup')
  if (slot !== 'ok') return { error: slot === 'busy' ? 'form_busy' : 'form_too_many', values }

  const { data: gov } = await sb().from('governorates').select('code').eq('code', values.governorate).maybeSingle()
  if (!gov) return { error: 'zone_required', values }
  const { data: taken } = await sb().from('citizens').select('id').eq('phone', phone).maybeSingle()
  if (taken) return { error: 'phone_known', values }

  const { data: role } = await sb().from('roles').select('id').eq('code', 'citoyen').maybeSingle()
  if (!role) return { error: 'generic', values }

  const { data: citizen, error } = await sb()
    .from('citizens')
    .insert({ user_id: session.userId, full_name: values.fullName, phone, email: values.email || null, governorate_code: values.governorate, created_by: session.userId })
    .select('id, ref')
    .single()
  if (error || !citizen) {
    if (error?.code === '23505') {
      // ضغطتين في نفس اللحظة (الحساب لقى ملفّو)، ولّا الرقم تسجّل في الأثناء
      const { data: mine } = await sb().from('citizens').select('id').eq('user_id', session.userId).maybeSingle()
      if (mine) redirect(next)
      return { error: 'phone_known', values }
    }
    console.error('client link', error?.message)
    return { error: 'generic', values }
  }

  const { error: roleError } = await sb().from('user_roles').upsert({ user_id: session.userId, role_id: role.id }, { onConflict: 'user_id,role_id', ignoreDuplicates: true })
  if (roleError) {
    // ملفّ بلا دور ما يتحلّش كيما لازم: يتنحّى توّا، والطلب يتعاود
    await sb().from('citizens').delete().eq('id', citizen.id)
    console.error('client link role', roleError.message)
    return { error: 'generic', values }
  }

  await audit(session, 'citizen.signup', 'citizen', citizen.id as string, { after: { ref: citizen.ref, linked_account: true } })
  // ما اختارو زائراً (الاختيار بلا حساب) يدخل لوحتو
  await adoptVisitorBasket(citizen.id as string)
  redirect(withFlash(next, 'ok', 'client_linked'))
}
