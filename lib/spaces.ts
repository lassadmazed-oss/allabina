import type { Session } from '@/lib/auth'
import type { Locale } from '@/lib/i18n'
import { equipeDict } from '@/lib/i18n/esp-equipe'

/**
 * الحساب الواحد (26/11/2026، صاحب المشروع: «the same account can be a cleint an admin a copmy»): فضاءات نفس الحساب
 * تُحسب من الجلسة (lib/auth.ts)، بلا قراءة زايدة. دوالّ بلا قاعدة: تتجرّب في tests/compte-unique.test.ts.
 */

/** فضاءات الحساب، بالترتيب اللي تبان بيه في القائمة: الحريف · الشركة · الإدارة */
export type SpaceKey = 'client' | 'company' | 'admin'

export const isSpaceKey = (v: string | null | undefined): v is SpaceKey => v === 'client' || v === 'company' || v === 'admin'

export function spacesOf(session: Session): SpaceKey[] {
  const out: SpaceKey[] = []
  if (session.citizenId) out.push('client')
  if (session.supplierId && session.permissions.has('supplier.self')) out.push('company')
  if (session.kind === 'staff') out.push('admin')
  return out
}

export function spaceHref(space: SpaceKey, locale: Locale): string {
  return space === 'admin' ? `/${locale}/admin` : space === 'company' ? `/${locale}/fournisseur` : `/${locale}/client`
}

/**
 * أبواب «فضاءاتك» في هيكل الفضاء: كلّ فضاء من فضاءات الحساب، واللي هو فيه توّا معلَّم. والجرس ولّى لكلّ فضاء وحدو
 * (04/12/2026): على باب فضاء آخر، عدد إشعاراتو اللي ما تقراوش (lib/notification-queries.ts · getUnreadElsewhere).
 */
export function spaceLinks(
  session: Session,
  locale: Locale,
  labels: Record<SpaceKey, string>,
  current: SpaceKey,
  unread: Partial<Record<SpaceKey, number>> = {}
): { key: SpaceKey | 'tache'; href: string; label: string; current: boolean; unread: number }[] {
  const links: { key: SpaceKey | 'tache'; href: string; label: string; current: boolean; unread: number }[] = spacesOf(session).map((key) => ({
    key,
    href: spaceHref(key, locale),
    // عضو فريق يهبّط المنتوجات (22/12/2026): الباب «منتوجات اللَّبنة»، موش شركة متاعو
    label: key === 'company' && session.house ? (locale === 'fr' ? 'Produits Al Labina' : 'منتوجات اللَّبنة') : labels[key],
    current: key === current,
    unread: key === current ? 0 : (unread[key] ?? 0),
  }))
  // «مهامي» (المهام بالكعبة، 07/12/2026): لمن عندو مهمّة مخزّنة — باب لشاشات مهامو من أيّ فضاء
  if ((session.tasks?.length ?? 0) > 0) links.push({ key: 'tache', href: `/${locale}/tache`, label: equipeDict(locale).space, current: false, unread: 0 })
  return links
}

/**
 * الشركة متاع عضو الفريق نفسو (الحساب الواحد، 26/11/2026): ما يقبلهاش، ما يوثّقهاش، ما يعطيهاش باك ولا يخلّص
 * فاتورتها، ولا يقرّر في محتواها ولا يبعثلها مهمّة. واحد آخر من الفريق يعملها. true = ممنوع.
 */
export function ownCompany(session: Session, supplierId: string | null | undefined): boolean {
  return !!supplierId && !!session.supplierId && session.supplierId === supplierId
}

/**
 * استمارة «سجّل شركتك» (بالدعوة إن جات منها) — الوجهة بعد الدخول بالرقم: كود SMS محلول، الزائر يثبّت رقمو
 * الأوّل، ومن بعد يلقى استمارة الشركة وهو داخل (الحساب الواحد، الدفعة الثانية).
 */
export function companySignupPath(locale: string, invitation?: string, metier?: string, choice?: { pack?: string; bill?: string }): string {
  const q = new URLSearchParams()
  if (invitation && /^[A-Za-z0-9_-]{1,40}$/.test(invitation)) q.set('invitation', invitation)
  if (metier && /^[a-z_-]{1,30}$/.test(metier)) q.set('metier', metier)
  // the pack and the period chosen on /packs (10/12/2026): they go through the phone door and back
  if (choice?.pack && /^[A-Za-z0-9_-]{1,30}$/.test(choice.pack)) q.set('pack', choice.pack)
  if (choice?.bill === 'year') q.set('bill', 'year')
  const query = q.toString()
  return `/${locale}/fournisseur/inscription${query ? `?${query}` : ''}`
}
