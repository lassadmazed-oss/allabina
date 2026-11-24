'use server'

import { after } from 'next/server'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { normalizePhone } from '@/lib/citizens'
import { refFromArticleSlug } from '@/lib/choices'
import { opt, str, withFlash } from '@/lib/form'
import { takeFormSlot } from '@/lib/form-limits'
import { getDict, toLocale } from '@/lib/i18n'
import { flushNotificationEmails } from '@/lib/notify-emails'
import { sb } from '@/lib/supabase'
import { humanCheck } from '@/lib/turnstile'

/** نفس حدّ طلبات الاتّصال: رقم واحد لا يغرق الفريق */
const QUOTES_PER_HOUR = 3

/**
 * «اطلب ديفي من اللَّبنة» على قطعة من الكاتالوج (المرحلة 5 من خطّة 21/11/2026): «الاتّصال يتعدّى ديما من
 * اللَّبنة … موش تليفون الشريك». الزائر يكتب اسمو ورقمو وشنوّة يحبّ، بلا حساب.
 *
 * الطلب يتسجّل كطلب اتّصال على شركة القطعة (`partner_leads`، بالقطعة): القاعدة تنبّه الفريق برقمو، والشركة
 * توصلها المعلومة بلا الرقم (قرار 21/11: تليفون الحريف ما يمشيش للمزوّد). عمومية كيما `sendPartnerLeadAction`:
 * خانة مخبّية للروبوتات، وحدّ بالساعة لكلّ رقم.
 *
 * بعد البعث: نفس الشاشة بالنتيجة فوق وملخّص الطلب — بمعرّف الطلب في العنوان، لا بالاسم ولا بالرقم.
 */
export async function requestQuoteAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  // الإيميلات اللي كتبتها القاعدة لهذا الحدث (للفريق وللشركة) تتبعث بعد الردّ
  after(() => flushNotificationEmails())
  const ref = refFromArticleSlug(str(form, 'article'))
  if (!ref) redirect(`/${locale}/choix`)
  const page = `/${locale}/choix/${ref.toLowerCase()}/devis`

  const name = str(form, 'full_name')
  const phone = normalizePhone(str(form, 'phone'))
  if (name.length < 2) redirect(withFlash(page, 'err', 'citizen_name'))
  if (!phone) redirect(withFlash(page, 'err', 'phone_invalid'))

  // القطعة لازم تكون ظاهرة للعموم توّا: غير الظاهرة = غير موجودة
  const { data: article } = await sb().from('choice_catalogue').select('article_id, ref, name, supplier_id').eq('ref', ref).maybeSingle()
  if (!article) redirect(`/${locale}/choix`)
  // روبوت عمّر الخانة المخبّية، أو رقم فات الحدّ: نفس الجواب، وما يتسجّل شيء
  if (str(form, 'company_url') !== '') redirect(`${page}?demande=recu`)
  const since = new Date(Date.now() - 3600_000).toISOString()
  const { count } = await sb().from('partner_leads').select('id', { count: 'exact', head: true }).eq('phone', phone).gte('created_at', since)
  if ((count ?? 0) >= QUOTES_PER_HOUR) redirect(`${page}?demande=recu`)
  // حدّ لكلّ جهاز وسقف للنهار (السبام، 24/11/2026) — هذا يتقال: اللي يبدّل الرقم في كلّ طلب يتحبس هنا
  // Cloudflare Turnstile (24/11/2026): إنسان موش روبوت — يتقبل وحدو ما دام المفاتيح موش موجودين
  if (!(await humanCheck(form))) redirect(withFlash(page, 'err', 'human_check'))
  const slot = await takeFormSlot('quote_request')
  if (slot !== 'ok') redirect(withFlash(page, 'err', slot === 'busy' ? 'form_busy' : 'form_too_many'))

  const note = opt(form, 'message')?.slice(0, 480) ?? null
  // الرسالة تبدا بالقطعة: الفريق والشركة يعرفو على شنوّة الديفي بلا ما يحلّو شيء
  const message = `${getDict(locale).cat.quoteFor}: ${article.name} (${article.ref})${note ? `\n${note}` : ''}`
  const session = await getSession()
  const { data: lead, error } = await sb()
    .from('partner_leads')
    .insert({
      supplier_id: article.supplier_id,
      citizen_id: session?.kind === 'citizen' ? session.citizenId : null,
      article_id: article.article_id,
      full_name: name.slice(0, 120),
      phone,
      message,
      kind: 'contact',
    })
    .select('id')
    .single()
  if (error || !lead) redirect(withFlash(page, 'err', 'generic'))
  redirect(`${page}?demande=${lead.id}`)
}
