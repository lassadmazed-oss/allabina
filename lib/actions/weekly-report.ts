'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { sendWeeklyReport } from '@/lib/weekly-report'

/**
 * «ابعثو توّا للمدير العامّ» من صفحة تقرير الجمعة: نفس الرسالة متاع الجمعة، بمفتاح وحدو (ما تمنعش رسالة الجمعة).
 * لمن يتابع الشركاء.
 */
export async function sendWeeklyReportAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'suppliers.followup')
  const page = `/${locale}/admin/prospection/rapport`
  const result = await sendWeeklyReport({ manual: { actorId: actor.userId } })
  await audit(actor, 'report.weekly_email', 'email_outbox', null, { after: result })
  const total = Object.values(result).reduce((a, b) => a + b, 0)
  if (total === 0) redirect(withFlash(page, 'err', 'weekly_no_manager'))
  if (result.sent > 0) redirect(withFlash(page, 'ok', 'weekly_sent'))
  // الإيميل موش مهيّأ (جهاز التطوير) ولّا المدير بلا إيميل: الرسالة تسجّلت في «الإيميلات» وما خرجتش
  redirect(withFlash(page, 'err', 'weekly_not_sent'))
}
