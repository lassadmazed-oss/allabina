import type { Session } from '@/lib/auth'
import type { Locale } from '@/lib/i18n'
import { allowedTaches } from '@/lib/tache'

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
  return space === 'admin' ? `/${locale}/admin` : space === 'company' ? `/${locale}/fournisseur` : `/${locale}/citoyen`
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
): { key: SpaceKey; href: string; label: string; current: boolean; unread: number }[] {
  return spacesOf(session).map((key) => ({ key, href: spaceHref(key, locale), label: labels[key], current: key === current, unread: key === current ? 0 : (unread[key] ?? 0) }))
}

/**
 * «مهامي» (/tache) in «فضاءاتك» (V4 agent 2, 08/12/2026; the owner: "how to access the spaces … it don't make any
 * sense"): a team account with at least one task screen (lib/tache) sees its tasks after its spaces, one tap away.
 * Not a SpaceKey: no file of its own and no bell (the guard is requireStaff), so spacesOf and the landing stay as they are.
 */
export function tasksLink(session: Session, locale: Locale, label: string, current = false): { key: 'tasks'; href: string; label: string; current: boolean; unread: number }[] {
  return session.kind === 'staff' && allowedTaches(session.permissions).length > 0 ? [{ key: 'tasks', href: `/${locale}/tache`, label, current, unread: 0 }] : []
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
export function companySignupPath(locale: string, invitation?: string, metier?: string): string {
  const q = new URLSearchParams()
  if (invitation && /^[A-Za-z0-9_-]{1,40}$/.test(invitation)) q.set('invitation', invitation)
  if (metier && /^[a-z_-]{1,30}$/.test(metier)) q.set('metier', metier)
  const query = q.toString()
  return `/${locale}/fournisseur/inscription${query ? `?${query}` : ''}`
}
