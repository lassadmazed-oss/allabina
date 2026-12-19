'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireSession } from '@/lib/auth'
import { emailPackRequested, emailPartnerSignup } from '@/lib/emails'
import { signupEmailError } from '@/lib/email-check'
import { EMAIL_MAX, withFlash } from '@/lib/form'
import { takeFormSlot } from '@/lib/form-limits'
import { toLocale } from '@/lib/i18n'
import { getPackSettings } from '@/lib/partner-queries'
import { isPeriod, isTrialCode, packFits, packPeriods, photoAllowance, tradeForKind } from '@/lib/partners'
import { requestSignupTrial } from '@/lib/signup-trial'
import { linkInvitedSignup } from '@/lib/prospect-invite'
import { adoptReferral } from '@/lib/esp-partenaire-referral'
import { fileOf, removeStored, storeUpload, type Stored } from '@/lib/storage'
import { sb } from '@/lib/supabase'
import { branchDraftsFrom, signupBranchCap, type BranchDraft } from '@/lib/branch-drafts'
import { saveSignupBranches } from '@/lib/signup-branches'

/**
 * «سجّل شركتك» وهو داخل بحسابو (الحساب الواحد، 26/11/2026، صاحب المشروع: «when a comeny hit hte سجل شركتك
 * he get the thign … ask to chnge acout … the same account can be a cleint an admin a copmy … jsut egester it
 * with his number»).
 *
 * ما عادش «اخرج وادخل بحساب آخر»: الشركة تتربط بنفس الحساب اللي هو داخل بيه (حريف، فريق)، يدخلها بنفس الرقم
 * ونفس كلمة السرّ، ويبدّل بين فضاءاتو من القائمة. حساب واحد = شركة وحدة (suppliers.user_id unique).
 *
 * - الإيميل معلومة على الشركة (اختياري)، موش باش يدخل بيه: الحساب مثبّت من قبل (داخل بيه توّا)، فما فمّاش رابط
 *   تأكيد يستنّاه — `email_confirmed_at` يتعمّر توّا (معناها «الحساب مثبّت»، وشروط التفعيل في الـCRM تقراها).
 * - الشركة «تستنّى التفعيل» كيما أيّ شريك: الفريق يتنبّه ويتّصل بيه، ويوصل الترحيب لإيميل الشركة إن كتبو.
 * - من رابط الدعوة (الـCRM): البطاقة تتربط بالشركة كيما في التسجيل العادي.
 * - الشعار وصورة الغلاف (على طريقة مزاد، الجزء السادس، 03/12/2026): اختياريين في الخطوة الأولى. يتفحصو
 *   ويتخزّنو قبل ما تتعمل الشركة — صورة غالطة ترجّع للخطوة الأولى وما تتعمل حتّى شركة. الشعار = شعار «واجهتي»،
 *   والغلاف = أوّل صورة من أعمالو (تبان في رأس صفحة الشركة)، في حدود صور «بلا باك».
 */

export type CompanyLinkState = {
  error?: 'company_required' | 'your_name_required' | 'email_required' | 'email_invalid' | 'file_type' | 'file_too_big' | 'branch_label' | 'form_too_many' | 'form_busy' | 'generic'
  values?: { company: string; contact: string; email: string; phone: string; governorate: string; trade: string; category: string; branches?: BranchDraft[] }
}

export async function linkCompanyAction(_prev: CompanyLinkState, form: FormData): Promise<CompanyLinkState> {
  const locale = toLocale(form.get('locale'))
  // أيّ حساب داخل (حريف، فريق): خرج في الأثناء؟ يمشي لصفحة الدخول
  const session = await requireSession(locale)

  const field = (key: string, max: number) => String(form.get(key) ?? '').trim().slice(0, max)
  const values = {
    company: field('company', 120),
    contact: field('contact', 80),
    email: field('email', EMAIL_MAX + 1).toLowerCase(),
    phone: field('phone', 30),
    governorate: field('governorate', 10),
    trade: field('trade', 30),
    category: field('category', 30),
    // «عندك شي مقرّ آخر؟» (04/12/2026)
    branches: branchDraftsFrom(form).drafts,
  }
  if (values.company.length < 2) return { error: 'company_required', values }
  if (values.contact.length < 2) return { error: 'your_name_required', values }
  // the e-mail is required (owner 10/12/2026: «make it NECESSARY, even at the account creation phase»)
  const mailError = signupEmailError(values.email)
  if (mailError) return { error: mailError, values }
  if (branchDraftsFrom(form).error) return { error: 'branch_label', values }
  // خانة ما يشوفهاش حدّ: روبوت (نفس قفل التسجيل العادي)
  if (String(form.get('company_url') ?? '') !== '') return { error: 'generic', values }
  const slot = await takeFormSlot('partner_signup')
  if (slot !== 'ok') return { error: slot === 'busy' ? 'form_busy' : 'form_too_many', values }

  const space = `/${locale}/fournisseur`
  // عندو شركة من قبل: يمشي لفضاءها
  const { data: existing } = await sb().from('suppliers').select('id').eq('user_id', session.userId).maybeSingle()
  if (existing) redirect(space)

  const { data: role } = await sb().from('roles').select('id').eq('code', 'fournisseur').maybeSingle()
  if (!role) return { error: 'generic', values }

  // الشعار وصورة الغلاف: يتخزّنو قبل الشركة، ويتنحّاو كان ما تعملتش
  const settings = await getPackSettings()
  const photos: { logo?: Stored; cover?: Stored } = {}
  const dropPhotos = async () => {
    for (const x of Object.values(photos)) await removeStored('partner', x.path)
  }
  const picked = [
    ['logo', fileOf(form, 'logo')],
    // الغلاف صورة من أعمالو: في حدود صور «بلا باك» (الإدارة تنجم تحطّها صفر)
    ['cover', photoAllowance(null, settings.free_photos) > 0 ? fileOf(form, 'cover') : null],
  ] as const
  for (const [key, file] of picked) {
    if (!file) continue
    const stored = await storeUpload('partner', file)
    if (!stored.ok) {
      await dropPhotos()
      return { error: stored.error === 'file_type' || stored.error === 'file_too_big' ? stored.error : 'generic', values }
    }
    photos[key] = stored.file
  }

  const { data: supplier, error: supplierError } = await sb()
    .from('suppliers')
    .insert({
      user_id: session.userId,
      company_name: values.company,
      contact_name: values.contact,
      phone: values.phone || null,
      email: values.email || null,
      governorate_code: values.governorate || null,
      trade: tradeForKind(values.trade, values.category),
      status: 'pending',
      // الحساب مثبّت (داخل بيه): ما يستنّى حتّى رابط
      email_confirmed_at: new Date().toISOString(),
    })
    .select('id, ref')
    .single()
  if (supplierError || !supplier) {
    await dropPhotos()
    // ضغطتين في نفس اللحظة: الثانية تلقى الشركة الأولى
    if (supplierError?.code === '23505') redirect(space)
    console.error('company link', supplierError?.message)
    return { error: 'generic', values }
  }

  const { error: roleError } = await sb().from('user_roles').upsert({ user_id: session.userId, role_id: role.id }, { onConflict: 'user_id,role_id', ignoreDuplicates: true })
  if (roleError) {
    // شركة بلا دور ما تتحلّش: تتنحّى توّا، والتسجيل يتعاود
    await sb().from('suppliers').delete().eq('id', supplier.id)
    await dropPhotos()
    console.error('company link role', roleError.message)
    return { error: 'generic', values }
  }

  await audit(session, 'supplier.signup', 'supplier', supplier.id as string, {
    after: { ref: supplier.ref, company_name: values.company, linked_account: true },
  })

  // الصور في «واجهتي»: الشعار، والغلاف أوّل صورة من أعمالو. ما دخلوش؟ الشركة تقعد، ويزيدهم من «واجهتي».
  const media = [
    ...(photos.logo ? [{ supplier_id: supplier.id, storage_path: photos.logo.path, mime: photos.logo.mime, size_bytes: photos.logo.size, is_logo: true, sort: 0 }] : []),
    ...(photos.cover ? [{ supplier_id: supplier.id, storage_path: photos.cover.path, mime: photos.cover.mime, size_bytes: photos.cover.size, is_logo: false, sort: 0 }] : []),
  ]
  if (media.length > 0) {
    const { error: mediaError } = await sb().from('partner_media').insert(media)
    if (mediaError) {
      console.error('company link photos', mediaError.message)
      await dropPhotos()
    } else if (photos.logo) await audit(session, 'partner.logo', 'supplier', supplier.id as string)
  }

  // «افتح شركتك» في زوز خطوات (03/12/2026، على طريقة مزاد): الباك المختار في الخطوة الثانية يولّي مطلب باك، كيما
  // «اشتراكي» في فضاء الشركة — نفس الأقفال: باك فعّال، موش المجّاني، يصلح لنشاطو، وبطريقة يتباع بيها.
  const packCode = field('pack_code', 40)
  // the branches written follow the pack chosen (owner via manager 10/12/2026, as «add a branch»): none without one
  let branchCap = 0
  // «جرّب 3 شهور ببلاش» (Saif 19/12/2026): the trial card = a trial request, no invoice; the team only approves
  if (isTrialCode(packCode)) await requestSignupTrial(supplier.id as string, tradeForKind(values.trade, values.category), session)
  else if (packCode) {
    const trade = tradeForKind(values.trade, values.category)
    const { data: row } = await sb().from('packs').select('code, is_free, trades, sells_monthly, sells_annual, branches_included, branch_monthly_price').eq('code', packCode).eq('is_active', true).maybeSingle()
    if (row && !row.is_free && packFits({ trades: (row.trades as string[] | null) ?? null }, trade)) {
      branchCap = signupBranchCap({ is_free: false, branches_included: row.branches_included as number | null, branch_monthly_price: row.branch_monthly_price as number | null })
      const offered = packPeriods({ is_free: false, sells_monthly: row.sells_monthly !== false, sells_annual: row.sells_annual !== false })
      const asked = field('period', 10)
      const period = isPeriod(asked) && offered.includes(asked) ? asked : offered[0]
      if (period) {
        const { error: packError } = await sb().from('suppliers').update({ requested_pack: packCode, requested_period: period, pack_requested_at: new Date().toISOString() }).eq('id', supplier.id)
        if (!packError) {
          await audit(session, 'pack.request', 'supplier', supplier.id as string, { after: { pack: packCode, period } })
          await emailPackRequested(supplier.id as string, packCode, period)
        } else console.error('company link pack', packError.message)
      }
    }
  }
  // الفروع اللي كتبها (04/12/2026): تتكتب في «فروعك» — للشركات والبنوك برك، كم ياخذ الباك المختار
  await saveSignupBranches(supplier.id as string, tradeForKind(values.trade, values.category), values.branches.slice(0, branchCap))
  const invitation = field('invitation', 40)
  if (invitation) await linkInvitedSignup(invitation, { id: supplier.id as string, ref: supplier.ref as string })
  // رابط الإحالة الشخصي (فضاء الشريك P5، 07/12/2026): «جات من عند فلان»
  await adoptReferral(supplier.id as string)
  // الترحيب (لإيميل الشركة إن كتبو) وتنبيه الفريق — كيما بعد تأكيد الإيميل في التسجيل العادي
  await emailPartnerSignup(supplier.id as string)
  redirect(withFlash(space, 'ok', 'company_linked'))
}
