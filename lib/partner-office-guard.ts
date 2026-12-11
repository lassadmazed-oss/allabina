import 'server-only'
import { redirect } from 'next/navigation'
import { requireStaff, type Session } from '@/lib/auth'
import type { Locale } from '@/lib/i18n'
import { partnersOffice, seesPartnerMoney } from '@/lib/partner-office'

/** الفواتير وطلبات الباكات: «يشوف الشركاء» وحقّ فلوس (lib/partner-office.ts) — العون التجاري يرجع لـ«ممنوع» */
export async function requirePartnerMoney(locale: Locale): Promise<Session> {
  const session = await requireStaff(locale, 'suppliers.read')
  if (!seesPartnerMoney(session.permissions)) redirect(`/${locale}/interdit`)
  return session
}

/** الإشهار، كاتالوج الاختيارات، طلبات المهنيين: «يشوف الشركاء» وحقّ عمل عليهم */
export async function requirePartnersOffice(locale: Locale): Promise<Session> {
  const session = await requireStaff(locale, 'suppliers.read')
  if (!partnersOffice(session.permissions)) redirect(`/${locale}/interdit`)
  return session
}
