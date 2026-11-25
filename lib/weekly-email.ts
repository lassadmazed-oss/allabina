import type { EmailData, EmailLocale } from '@/lib/email-templates'
import { formatDate } from '@/lib/format'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { isTrade } from '@/lib/partners'
import { PLAN_GOALS } from '@/lib/prospect-report'

/**
 * نصّ تقرير الجمعة بالإيميل (الـCRM، الدفعة الخامسة، 25/11/2026): دوالّ صافية، الأرقام تجي من lib/weekly-report.ts.
 */

export type WeeklyNumbers = {
  monday: string
  today: string
  contacts: number
  reached: number
  meetings: number
  activated: number
  refused: number
  activeSuppliers: number
  activeArchitects: number
  active: number
  referrals: number
  stalled: number
  overdue: number
  /** الأصناف الأساسية الناقصة؛ null = ما تختارتش */
  shortCategories: string[] | null
}

/** نصّ الرسالة بلغة المدير: نفس القالب متاع إشعارات الفريق */
export function weeklyNotice(n: WeeklyNumbers, locale: EmailLocale, site: string): NonNullable<EmailData['notice']> {
  const w = (locale === 'fr' ? fr : ar).weeklyEmail
  const trades = (locale === 'fr' ? fr : ar).partners.trades
  const num = (v: number) => `⁦${v}⁩`
  const short =
    n.shortCategories === null
      ? w.noBasic
      : n.shortCategories.length === 0
        ? w.noShort
        : n.shortCategories
            .slice(0, 8)
            .map((c) => (isTrade(c) ? trades[c] : c))
            .join(locale === 'fr' ? ', ' : '، ')
  return {
    subject: `${w.subject} (${formatDate(n.monday)} — ${formatDate(n.today)})`,
    intro: [w.intro],
    recap: [
      [w.contacts, `${num(n.contacts)} (${w.reached} ${num(n.reached)})`],
      [w.meetings, num(n.meetings)],
      [w.activated, num(n.activated)],
      [w.suppliers, `${num(n.activeSuppliers)} / ${num(PLAN_GOALS.suppliers)}`],
      [w.architects, `${num(n.activeArchitects)} / ${num(PLAN_GOALS.architects)}`],
      [w.active, num(n.active)],
      [w.referrals, num(n.referrals)],
      [w.stalled, num(n.stalled)],
      [w.overdue, num(n.overdue)],
      [w.refused, num(n.refused)],
      [w.short, short],
    ],
    next: [w.next],
    link: [w.link, `${site}/${locale}/admin/prospection/rapport`],
  }
}
