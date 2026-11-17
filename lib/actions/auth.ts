'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { normalizePhone, phoneAlias } from '@/lib/citizens'
import { citizenNext } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { authClient, sb } from '@/lib/supabase'

/**
 * الدخول والخروج وتسجيل المزوّد.
 *
 * الدخول يمرّ دائماً من عميل الجلسة (authClient) — لا من العميل السرّي:
 * دخولٌ على العميل السرّي كان سيحمّله جلسة مستخدم، فتصير كلّ قراءة بعده
 * بصلاحيات ذلك المستخدم لا بالمفتاح السرّي.
 */

export type LoginState = { error?: 'wrong' | 'suspended'; email?: string }

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const locale = toLocale(form.get('locale'))
  // الموظّف والمزوّد يدخلان ببريدهما؛ المواطن برقم هاتفه (بلا SMS)
  const email = String(form.get('email') ?? '').trim().toLowerCase()
  const password = String(form.get('password') ?? '')
  if (!email || !password) return { error: 'wrong', email }
  const phone = email.includes('@') ? null : normalizePhone(email)
  if (!email.includes('@') && !phone) return { error: 'wrong', email }

  const client = await authClient()
  const { data, error } = await client.auth.signInWithPassword({ email: phone ? phoneAlias(phone) : email, password })
  if (error || !data.user) return { error: 'wrong', email }

  const { data: profile } = await sb()
    .from('users')
    .select('kind, status')
    .eq('id', data.user.id)
    .maybeSingle()

  if (!profile || profile.status !== 'active') {
    await client.auth.signOut()
    return { error: 'suspended', email }
  }

  redirect(
    profile.kind === 'staff'
      ? `/${locale}/admin`
      : profile.kind === 'supplier'
        ? `/${locale}/fournisseur`
        : citizenNext(String(form.get('next') ?? ''), locale)
  )
}

export async function logoutAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const client = await authClient()
  await client.auth.signOut()
  redirect(`/${locale}/connexion`)
}

// ───────────────────────────────────────── تسجيل مزوّد (§2.3)

export type SignupState = {
  error?: 'company_required' | 'name_required' | 'email_invalid' | 'email_taken' | 'password_short' | 'generic'
  values?: { company: string; contact: string; email: string; phone: string; governorate: string }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export async function supplierSignupAction(_prev: SignupState, form: FormData): Promise<SignupState> {
  const locale = toLocale(form.get('locale'))
  const values = {
    company: String(form.get('company') ?? '').trim(),
    contact: String(form.get('contact') ?? '').trim(),
    email: String(form.get('email') ?? '').trim().toLowerCase(),
    phone: String(form.get('phone') ?? '').trim(),
    governorate: String(form.get('governorate') ?? '').trim(),
  }
  const password = String(form.get('password') ?? '')

  if (values.company.length < 2) return { error: 'company_required', values }
  if (values.contact.length < 2) return { error: 'name_required', values }
  if (!EMAIL.test(values.email)) return { error: 'email_invalid', values }
  if (password.length < 8) return { error: 'password_short', values }

  const { data: created, error: createError } = await sb().auth.admin.createUser({
    email: values.email,
    password,
    email_confirm: true,
  })
  if (createError || !created.user) {
    const taken = /already|registered|exists/i.test(createError?.message ?? '')
    return { error: taken ? 'email_taken' : 'generic', values }
  }
  const userId = created.user.id

  // الحساب بلا ملفّ ولا شركة حسابٌ يتيم: أيّ فشل بعده يمحوه كاملاً
  const fail = async (step: string, message: string): Promise<SignupState> => {
    console.error('supplier signup', step, message)
    await sb().auth.admin.deleteUser(userId)
    return { error: 'generic', values }
  }

  const { error: profileError } = await sb().from('users').insert({
    id: userId,
    kind: 'supplier',
    full_name: values.contact,
    email: values.email,
    phone: values.phone || null,
    locale,
  })
  if (profileError) return fail('profile', profileError.message)

  const { data: role } = await sb().from('roles').select('id').eq('code', 'fournisseur').maybeSingle()
  if (!role) return fail('role', 'role fournisseur missing')
  const { error: roleError } = await sb().from('user_roles').insert({ user_id: userId, role_id: role.id })
  if (roleError) return fail('user_role', roleError.message)

  const { data: supplier, error: supplierError } = await sb()
    .from('suppliers')
    .insert({
      user_id: userId,
      company_name: values.company,
      contact_name: values.contact,
      phone: values.phone || null,
      email: values.email,
      governorate_code: values.governorate || null,
      status: 'pending',
    })
    .select('id, ref')
    .single()
  if (supplierError || !supplier) return fail('supplier', supplierError?.message ?? 'no row')

  await audit({ userId, fullName: values.contact }, 'supplier.signup', 'supplier', supplier.id, {
    after: { ref: supplier.ref, company_name: values.company },
  })

  const client = await authClient()
  await client.auth.signInWithPassword({ email: values.email, password })
  redirect(`/${locale}/fournisseur`)
}
