import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { requireStaff, type Session } from '@/lib/auth'
import type { Locale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

/**
 * عضو من الفريق يهبّط المنتوجات من وسط الإدارة (سيف، 22/12/2026: «كيف يدخل من الإدارة نتاعو، تزيد للإدارة نتاعو»):
 * شركة «اللَّبنة» موش شركتو هو، فاللي عندو شركة في نفس الحساب ينجّم زادة، وشركتو ما تتمسّش.
 */
export const houseIdOf = cache(async (session: Session): Promise<string | null> => {
  if (session.kind !== 'staff' || session.mustChangePassword) return null
  // بلا شركة متاعو: الجلسة تعرفها من قبل (session_bundle)، بلا قراية زايدة
  if (session.house) return session.supplierId
  if (!session.supplierId) return null
  const [{ data: member }, { data: house }] = await Promise.all([
    sb().from('house_members').select('user_id').eq('user_id', session.userId).maybeSingle(),
    sb().from('suppliers').select('id').eq('is_house', true).maybeSingle(),
  ])
  return member ? ((house?.id as string | undefined) ?? null) : null
})

/** عضو من الفريق حلّولو المنتوجات: الجلسة ومعرّف «اللَّبنة». غيرو يتردّ */
export async function requireHouseTeam(locale: Locale): Promise<{ session: Session; houseId: string }> {
  const session = await requireStaff(locale)
  const houseId = await houseIdOf(session)
  if (!houseId) redirect(`/${locale}/interdit`)
  return { session, houseId }
}
