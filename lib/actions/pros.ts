'use server'

import { revalidatePath } from '@/lib/revalidate'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { normalizePhone } from '@/lib/citizens'
import { isEmail } from '@/lib/email-core'
import { emailProApplication } from '@/lib/emails'
import { isUuid, opt, str, withFlash } from '@/lib/form'
import { takeFormSlot } from '@/lib/form-limits'
import { toLocale } from '@/lib/i18n'
import { ABOUT_MAX, ABOUT_MIN, APPLICATIONS_PER_DAY, cleanExperience, isCraft, isProStatus } from '@/lib/pros'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { sb } from '@/lib/supabase'
import { humanCheck } from '@/lib/turnstile'

/**
 * «مهني تحبّ تخدم؟» — طلبٌ بلا حساب يصل الإدارة وحدها (lib/pros.ts).
 *
 * من يكتب لا هويّة له عندنا، فلا يُصدَّق منه إلّا ما يُفحص: الرقم يُضبط، النصّ يُقصّ، الحرفة من
 * القائمة، والملفّ يُفحص نوعاً وحجماً قبل أن يُخزَّن في سلّة خاصّة. خانةٌ خفيّة يملؤها الروبوت لا
 * الإنسان، وحدٌّ لما يُبعث من نفس الرقم في اليوم — ومن تجاوزه يرى جواب النجاح نفسه.
 */
export async function submitProApplicationAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const page = `/${locale}/professionnels`
  const fail = (code: string): string => `${withFlash(page, 'err', code)}#form`
  const done = `${page}?envoye=1#recu`

  const name = str(form, 'full_name')
  const phone = normalizePhone(str(form, 'phone'))
  const email = str(form, 'email').toLowerCase()
  const craft = str(form, 'craft')
  const craftOther = str(form, 'craft_other')
  const experience = cleanExperience(str(form, 'experience_years'))
  const about = str(form, 'about')
  const governorate = str(form, 'governorate')
  if (name.length < 2) redirect(fail('citizen_name'))
  if (!phone) redirect(fail('phone_invalid'))
  if (email && !isEmail(email)) redirect(fail('email_invalid'))
  if (!isCraft(craft) || (craft === 'autre' && craftOther.length < 2)) redirect(fail('pro_craft'))
  if (experience === undefined) redirect(fail('quantity_invalid'))
  if (about.length < ABOUT_MIN) redirect(fail('pro_about'))

  if (str(form, 'company_url') !== '') redirect(done)
  const since = new Date(Date.now() - 86_400_000).toISOString()
  const { count } = await sb().from('pro_applications').select('id', { count: 'exact', head: true }).eq('phone', phone).gte('created_at', since)
  if ((count ?? 0) >= APPLICATIONS_PER_DAY) redirect(done)
  // حدّ لكلّ جهاز وسقف للنهار (السبام، 24/11/2026) — هذا يتقال: اللي يبدّل الرقم في كلّ طلب يتحبس هنا
  // Cloudflare Turnstile (24/11/2026): إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) redirect(fail('human_check'))
  const slot = await takeFormSlot('pro_application')
  if (slot !== 'ok') redirect(fail(slot === 'busy' ? 'form_busy' : 'form_too_many'))

  let zone: string | null = null
  if (governorate) {
    const { data } = await sb().from('governorates').select('code').eq('code', governorate).maybeSingle()
    zone = (data?.code as string | undefined) ?? null
  }

  // الملفّ اختياري: سيرته الذاتية أو صورة من عمله — يُفحص ثمّ يُخزَّن، لا العكس
  const file = fileOf(form, 'cv')
  const stored = file ? await storeUpload('candidature', file) : null
  if (stored && !stored.ok) redirect(fail(stored.error))

  const { data: row, error } = await sb()
    .from('pro_applications')
    .insert({
      full_name: name.slice(0, 120),
      phone,
      email: email || null,
      governorate_code: zone,
      craft,
      craft_other: craft === 'autre' ? craftOther.slice(0, 80) : null,
      experience_years: experience,
      about: about.slice(0, ABOUT_MAX),
      cv_path: stored?.ok ? stored.file.path : null,
      cv_mime: stored?.ok ? stored.file.mime : null,
      cv_size: stored?.ok ? stored.file.size : null,
    })
    .select('id')
    .single()
  if (error || !row) {
    if (stored?.ok) await removeStored('candidature', stored.file.path)
    redirect(fail('generic'))
  }

  // تنبيه للفريق بالإيميل (إن كان مهيّأً): لا يوقف الطلب إن لم يُبعث
  await emailProApplication(row.id as string)
  revalidatePath(`/${locale}/admin/candidatures`)
  redirect(done)
}

/** الإدارة تسجّل أين وصل الطلب: اتّصلنا به، مقبول، أو غير مناسب — مع ملاحظتها */
export async function setProApplicationStatusAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const page = `/${locale}/admin/candidatures`
  const id = str(form, 'id')
  const status = str(form, 'status')
  if (!isUuid(id) || !isProStatus(status)) redirect(withFlash(page, 'err', 'not_found'))

  const { data: before } = await sb().from('pro_applications').select('id, ref, status').eq('id', id).maybeSingle()
  if (!before) redirect(withFlash(page, 'err', 'not_found'))

  const note = opt(form, 'note')?.slice(0, 500) ?? null
  const { error } = await sb().from('pro_applications').update({ status, note, decided_by: actor.userId, decided_at: new Date().toISOString() }).eq('id', id)
  if (error) redirect(withFlash(page, 'err', 'generic'))

  await audit(actor, 'pro.status', 'pro_application', id, { before: { status: before.status }, after: { ref: before.ref, status }, note })
  revalidatePath(page)
  redirect(withFlash(page, 'ok', 'pro_status'))
}
