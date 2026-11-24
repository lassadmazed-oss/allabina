'use server'

import { after } from 'next/server'
import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { isEmailAddress, str, withFlash } from '@/lib/form'
import { takeFormSlot } from '@/lib/form-limits'
import { toLocale } from '@/lib/i18n'
import { confirmPage, confirmPartnerAccount, consumeConfirmation, onDevMachine, resendDecision, sendPartnerConfirmation, unconfirmedPartnerByEmail, verifyPage } from '@/lib/partner-confirm'
import { normalizeEmail, sameEmail } from '@/lib/password-reset'
import { openSessionFor } from '@/lib/phone-login'
import { sb } from '@/lib/supabase'
import { humanCheck } from '@/lib/turnstile'

/**
 * تأكيد إيميل الشريك (24/11/2026، «إيه، ابدا بتأكيد الإيميل للشريك») — الضغطة على «أكّد إيميلي»،
 * و«ابعثلي رابط جديد». الاثنين عموميين (الشريك ما دخلش بعد): الرابط هو المفتاح، والإعادة محدودة.
 */

/** «أكّد إيميلي»: الرابط يتستهلك مرّة، الحساب يتأكّد، الترحيب يتبعث والفريق يتنبّه، ويدخل لفضائو */
export async function confirmPartnerEmailAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const invalid = withFlash(verifyPage(locale), 'err', 'confirm_invalid')
  const used = await consumeConfirmation(str(form, 'token'))
  if (!used) redirect(invalid)

  // الإيميل اللي مشالو الرابط لازم يكون هو إيميل الدخول توّا، والحساب شريك موش موقوف
  const { data: user } = await sb().from('users').select('id, email, kind, status, full_name').eq('id', used.userId).maybeSingle()
  if (!user || user.kind !== 'supplier' || user.status !== 'active' || !sameEmail(user.email as string, used.email)) redirect(invalid)
  const { data: supplier } = await sb().from('suppliers').select('id, ref').eq('user_id', used.userId).maybeSingle()
  if (!supplier) redirect(invalid)

  const confirmed = await confirmPartnerAccount(supplier.id as string, { welcome: true })
  if (confirmed) await audit({ userId: user.id as string, fullName: user.full_name as string }, 'supplier.email_confirmed', 'supplier', supplier.id as string, { after: { ref: supplier.ref, by: 'link' } })

  // الجلسة: الرابط أثبت إنّو صاحب الإيميل — يدخل بلا ما يكتب كلمة السرّ (lib/phone-login.ts)
  if (!(await openSessionFor(user.email as string))) redirect(withFlash(`/${locale}/connexion`, 'ok', 'email_confirmed'))
  redirect(withFlash(`/${locale}/fournisseur`, 'ok', 'email_confirmed'))
}

/**
 * «ابعثلي رابط جديد»: بالإيميل اللي سجّل بيه. نفس الجواب في كلّ الحالات (إيميل موش مسجّل، مأكّد قبل،
 * ولّا فات الحدّ) — الصفحة ما تقولش شكون مسجّل، والبعث بعد الردّ. حدّ للجهاز وللحساب.
 */
export async function resendPartnerConfirmAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const page = verifyPage(locale)
  const email = normalizeEmail(str(form, 'email'))
  if (!isEmailAddress(email)) redirect(withFlash(page, 'err', 'email_invalid'))
  // Cloudflare Turnstile (24/11/2026): إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) redirect(withFlash(page, 'err', 'human_check'))
  const slot = await takeFormSlot('partner_confirm')
  if (slot !== 'ok') redirect(withFlash(page, 'err', slot === 'busy' ? 'form_busy' : 'form_too_many'))

  const send = async (): Promise<string | null> => {
    const account = await unconfirmedPartnerByEmail(email)
    if (!account || (await resendDecision(account.userId)) !== 'send') return null
    return (await sendPartnerConfirmation(account)).token
  }
  if (await onDevMachine()) {
    // جهاز التطوير: ما يخرج حتّى إيميل، والرابط يتحلّ على الشاشة
    const token = await send()
    if (token) redirect(withFlash(confirmPage(locale, token), 'ok', 'confirm_dev'))
  } else {
    after(async () => {
      try {
        await send()
      } catch {
        // الإيميل ما يكسرش الصفحة: يعاود يطلب
      }
    })
  }
  redirect(withFlash(page, 'ok', 'confirm_resent'))
}
