import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { authClient, sb } from '@/lib/supabase'
import type { Locale } from '@/lib/i18n'
import { RETIRED_PERMISSIONS, type Permission } from '@/lib/rbac'

/**
 * من أنا، وماذا يحقّ لي — كرّاس الشروط §10.3.
 *
 * الهويّة يشهد بها خادم التوثيق (getUser يتحقّق من الرمز عنده، لا من
 * الكعكة وحدها). والصلاحيات تُقرأ من القاعدة في كلّ طلب: دورٌ سُحب
 * ينتهي أثره فوراً، لا بعد انتهاء الجلسة.
 *
 * الصلاحيات للشخص (24/11/2026): ما تعطيه أدواره، ناقص ما نُزع منه، زائد ما زِيد له — تُقرأ من
 * النظرة user_effective_permissions، فلا يُحسب الفرق في مكانين.
 *
 * والفضاءات الثلاثة مفصولة هنا: موظّف، مزوّد، مواطن. مزوّدٌ لا يدخل
 * الإدارة ولو كتب عنوانها، وموظّف لا يتصرّف باسم مزوّد.
 */

export type Session = {
  userId: string
  kind: 'staff' | 'supplier' | 'citizen'
  fullName: string
  email: string | null
  roles: string[]
  permissions: ReadonlySet<string>
  /** للمزوّد وحده: شركته */
  supplierId: string | null
  supplierStatus: 'pending' | 'active' | 'suspended' | null
  /** للمواطن وحده: ملفّه */
  citizenId: string | null
  /** دخل بكلمة سرّ مؤقّتة (scripts/temp-password.mjs): لا يُفتح له إلّا تبديلها */
  mustChangePassword: boolean
}

/** كلمة سرّ الموظّف: اثنا عشر حرفاً على الأقلّ — كما في سكربتات الطرفية */
export const STAFF_PASSWORD_MIN = 12

type RoleJoin = { roles: { code: string } | null }

export const getSession = cache(async (): Promise<Session | null> => {
  const client = await authClient()
  const { data } = await client.auth.getUser()
  const user = data.user
  if (!user) return null

  const [{ data: profile }, { data: roleRows }, { data: permissionRows }] = await Promise.all([
    sb().from('users').select('id, kind, full_name, email, status').eq('id', user.id).maybeSingle(),
    sb().from('user_roles').select('roles(code)').eq('user_id', user.id),
    sb().from('user_effective_permissions').select('permission_code').eq('user_id', user.id),
  ])
  if (!profile || profile.status !== 'active') return null

  const roles: string[] = []
  for (const row of (roleRows ?? []) as unknown as RoleJoin[]) {
    if (row.roles) roles.push(row.roles.code)
  }
  // صلاحية قُسّمت لا تُحمل في الجلسة: لا مسار في الكود يفتح بها باباً
  const permissions = new Set<string>()
  for (const row of (permissionRows ?? []) as { permission_code: string }[]) {
    if (!RETIRED_PERMISSIONS.includes(row.permission_code)) permissions.add(row.permission_code)
  }

  let supplierId: string | null = null
  let supplierStatus: Session['supplierStatus'] = null
  if (profile.kind === 'supplier') {
    const { data: supplier } = await sb()
      .from('suppliers')
      .select('id, status')
      .eq('user_id', user.id)
      .maybeSingle()
    supplierId = supplier?.id ?? null
    supplierStatus = (supplier?.status as Session['supplierStatus']) ?? null
  }

  let citizenId: string | null = null
  if (profile.kind === 'citizen') {
    const { data: citizen } = await sb().from('citizens').select('id').eq('user_id', user.id).maybeSingle()
    citizenId = citizen?.id ?? null
  }

  return {
    userId: profile.id,
    kind: profile.kind,
    fullName: profile.full_name,
    email: profile.email,
    roles,
    permissions,
    supplierId,
    supplierStatus,
    citizenId,
    // من خادم التوثيق في كلّ طلب: تبديل الكلمة يرفع العلامة فوراً
    mustChangePassword: user.app_metadata?.temp_password === true,
  }
})

/** الصفحة التي يُرسَل إليها كلّ صنف بعد الدخول */
export function homeOf(session: Session, locale: Locale): string {
  if (session.kind === 'staff') return `/${locale}/admin`
  if (session.kind === 'supplier') return `/${locale}/fournisseur`
  if (session.kind === 'citizen') return `/${locale}/citoyen`
  return `/${locale}`
}

/**
 * موظّف، وله هذه الصلاحية (إن طُلبت). غيره يُردّ: للدخول أو لصفحة المنع.
 *
 * من دخل بكلمة سرّ مؤقّتة يُحوَّل إلى «حسابي» من كلّ صفحة ومن كلّ عملية حتّى يختار كلمته.
 * `allowTemporary` لصفحة «حسابي» وعمليتها وهيكل الإدارة وحدها.
 */
export async function requireStaff(locale: Locale, permission?: Permission, options: { allowTemporary?: boolean } = {}): Promise<Session> {
  const session = await getSession()
  if (!session) redirect(`/${locale}/connexion`)
  if (session.kind !== 'staff') redirect(`/${locale}/interdit`)
  if (session.mustChangePassword && !options.allowTemporary) redirect(`/${locale}/admin/compte`)
  if (permission && !session.permissions.has(permission)) redirect(`/${locale}/interdit`)
  return session
}

/** أيّ صاحب حساب، مهما كان فضاؤه (الإشعارات، 21/11/2026): ما يخصّه يُقرأ بمعرّف جلسته وحده */
export async function requireSession(locale: Locale): Promise<Session> {
  const session = await getSession()
  if (!session) redirect(`/${locale}/connexion`)
  return session
}

/** مزوّد له شركة. حالة الشركة (معلَّقة/موقوفة) تفحصها كلّ عملية بحسبها. */
export async function requireSupplier(locale: Locale): Promise<Session & { supplierId: string }> {
  const session = await getSession()
  if (!session) redirect(`/${locale}/connexion`)
  if (session.kind !== 'supplier' || !session.supplierId || !session.permissions.has('supplier.self')) {
    redirect(`/${locale}/interdit`)
  }
  return session as Session & { supplierId: string }
}

/**
 * مواطن له ملفّ. يرى ملفّه هو ومطالبه هو: معرّف الملفّ يأتي من الجلسة
 * دائماً، ولا يُقرأ من نموذج ولا من عنوان.
 */
export async function requireCitizen(locale: Locale): Promise<Session & { citizenId: string }> {
  const session = await getSession()
  if (!session) redirect(`/${locale}/connexion`)
  if (session.kind !== 'citizen' || !session.citizenId) redirect(`/${locale}/interdit`)
  return session as Session & { citizenId: string }
}
