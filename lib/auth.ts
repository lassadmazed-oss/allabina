import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { authClient, sb } from '@/lib/supabase'
import type { Locale } from '@/lib/i18n'
import { RETIRED_PERMISSIONS, STAFF_ROLES, type Permission } from '@/lib/rbac'
import { isTacheKey, tasksOnly, type TaskGrant } from '@/lib/tache'

/**
 * من أنا، وماذا يحقّ لي — كرّاس الشروط §10.3.
 *
 * الهويّة لا تُؤخذ من الكعكة وحدها: إمضاء الرمز يتثبّت بمفتاح خادم التوثيق العمومي (getClaims)، والجلسة
 * تتثبّت من القاعدة في كلّ طلب (session_state: ما خرجش منها، الحساب موش ممسوح ولا موقوف) — وهذا ما كان
 * يثبّتو getUser، بلا رحلة زايدة (السرعة، 25/11/2026). والصلاحيات تُقرأ من القاعدة في كلّ طلب: دورٌ سُحب
 * ينتهي أثره فوراً، لا بعد انتهاء الجلسة.
 *
 * الصلاحيات للشخص (24/11/2026): ما تعطيه أدواره، ناقص ما نُزع منه، زائد ما زِيد له — تُقرأ من
 * النظرة user_effective_permissions، فلا يُحسب الفرق في مكانين.
 *
 * والفضاءات الثلاثة مفصولة هنا: الإدارة، الشركة، الحريف. مزوّدٌ لا يدخل الإدارة ولو كتب عنوانها، وموظّف لا
 * يتصرّف باسم مزوّد. والحساب الواحد (26/11/2026) ينجّم يحمل الثلاثة: فضاء الشركة لشركتو هو برك (مربوطة
 * بحسابو)، وملفّ الحريف لملفّو هو برك — والإدارة لنوع الحساب «فريق» وحدو.
 */

export type Session = {
  userId: string
  kind: 'staff' | 'supplier' | 'citizen'
  fullName: string
  email: string | null
  roles: string[]
  permissions: ReadonlySet<string>
  /** شركته، إن كانت للحساب شركة — مهما كان نوع الحساب (الحساب الواحد، 26/11/2026) */
  supplierId: string | null
  supplierStatus: 'pending' | 'active' | 'suspended' | 'rejected' | null
  /** كونت منتوجات متاع الإدارة (22/12/2026): شركتو «اللَّبنة»، وما يحلّ كان شاشة المنتوجات */
  house?: boolean
  /** ملفّه كحريف، إن كان له ملفّ — مهما كان نوع الحساب */
  citizenId: string | null
  /** دخل بكلمة سرّ مؤقّتة (scripts/temp-password.mjs): لا يُفتح له إلّا تبديلها */
  mustChangePassword: boolean
  /** «العرض» (users.display_prefs, lib/display.ts): read with the profile, so the admin frame needs no extra query (V4 speed) */
  displayPrefs?: unknown
  /** مهامو المخزّنة بالكعبة (user_tasks، 07/12/2026): تزيد شاشاتها برك، ما تبدّل حتّى صلاحية — lib/tache.ts */
  tasks?: readonly TaskGrant[]
}

/** كلمة سرّ الموظّف: اثنا عشر حرفاً على الأقلّ — كما في سكربتات الطرفية */
export const STAFF_PASSWORD_MIN = 12

type RoleJoin = { roles: { code: string } | null }

type SessionState = { alive: boolean; temp_password: boolean }

/**
 * نوع إمضاء الرمز، مرّة في كلّ نسخة من الخادم (السرعة، 25/11/2026). ES256: getClaims يتثبّت هنا بلا رحلة. HS256
 * (المفتاح القديم): getClaims يسأل خادم التوثيق في كلّ طلب (قرابة 100 ms) — كان هكّا، تبديل المفتاح في لوحة
 * Supabase (JWT Keys) يربّح الرحلة. اسم الخوارزمية برك يتكتب، حتّى معطى آخر.
 */
let signingNoted = false
function noteSigning(alg: unknown): void {
  if (signingNoted || typeof alg !== 'string') return
  signingNoted = true
  console.info(`[auth] jwt alg ${alg}`)
}

/** What getSession reads about the account, the same whichever way it was read */
type SessionRows = {
  state: SessionState | undefined
  profile: { id: string; kind: Session['kind']; full_name: string; email: string | null; status: string; display_prefs: unknown } | null
  roleRows: RoleJoin[]
  permissionRows: { permission_code: string }[]
  supplier: { id: string; status: string; is_house?: boolean } | null
  citizen: { id: string } | null
  taskRows: { task: string; project_id: string | null }[]
}

/** session_bundle's answer (supabase/migrations/20270416090000_session_bundle.sql) */
type SessionBundle = {
  state: SessionState | null
  profile: SessionRows['profile']
  roles: string[] | null
  permissions: string[] | null
  supplier: SessionRows['supplier']
  citizen: SessionRows['citizen']
  tasks: SessionRows['taskRows'] | null
}

/**
 * Speed (09/12/2026, report #8): the session's seven reads — its state, the account, its roles, its permissions, its
 * company, its client file, its tasks — in ONE call to the database, session_bundle, made on every signed-in request.
 * Same answers (checked field by field on every local account). If the function is missing or fails (a database not
 * yet migrated), the seven reads as before, noted once. Only the reading changed: getSession decides as before.
 */
let bundleNoted = false
async function readSessionRows(sessionId: string, userId: string): Promise<SessionRows> {
  const { data, error } = await sb().rpc('session_bundle', { p_session: sessionId, p_user: userId })
  const bundle = (error ? null : data) as SessionBundle | null
  if (bundle) {
    return {
      state: bundle.state ?? undefined,
      profile: bundle.profile ?? null,
      roleRows: (bundle.roles ?? []).map((code) => ({ roles: { code } })),
      permissionRows: (bundle.permissions ?? []).map((permission_code) => ({ permission_code })),
      supplier: bundle.supplier ?? null,
      citizen: bundle.citizen ?? null,
      taskRows: bundle.tasks ?? [],
    }
  }
  if (!bundleNoted) {
    bundleNoted = true
    console.warn(`[auth] session_bundle unavailable (${error?.code ?? 'no answer'}): the seven reads`)
  }
  const [{ data: stateRows }, { data: profile }, { data: roleRows }, { data: permissionRows }, { data: own }, { data: citizen }, { data: taskRows }, { data: member }] = await Promise.all([
    sb().rpc('session_state', { p_session: sessionId, p_user: userId }),
    sb().from('users').select('id, kind, full_name, email, status, display_prefs').eq('id', userId).maybeSingle(),
    sb().from('user_roles').select('roles(code)').eq('user_id', userId),
    sb().from('user_effective_permissions').select('permission_code').eq('user_id', userId),
    sb().from('suppliers').select('id, status, is_house').eq('user_id', userId).maybeSingle(),
    sb().from('citizens').select('id').eq('user_id', userId).maybeSingle(),
    sb().from('user_tasks').select('task, project_id').eq('user_id', userId),
    sb().from('house_members').select('user_id').eq('user_id', userId).maybeSingle(),
  ])
  const supplier = own ?? (member ? (await sb().from('suppliers').select('id, status, is_house').eq('is_house', true).maybeSingle()).data : null)
  return {
    state: ((stateRows ?? []) as SessionState[])[0],
    profile: (profile ?? null) as SessionRows['profile'],
    roleRows: (roleRows ?? []) as unknown as RoleJoin[],
    permissionRows: (permissionRows ?? []) as { permission_code: string }[],
    supplier: (supplier ?? null) as SessionRows['supplier'],
    citizen: (citizen ?? null) as SessionRows['citizen'],
    taskRows: (taskRows ?? []) as SessionRows['taskRows'],
  }
}

export const getSession = cache(async (): Promise<Session | null> => {
  // السرعة (25/11/2026): الإمضاء يتثبّت هنا بالمفتاح العمومي (getClaims)، بلا رحلة لخادم التوثيق. اللي كان
  // يثبّتو getUser زيادة على الإمضاء — الجلسة مازالت حيّة (ما خرجش منها، ما تسكّرتش)، الحساب موش ممسوح ولا
  // موقوف، وعلامة الكلمة المؤقّتة كيما هي توّا — تثبّتو session_state من القاعدة، في نفس الرحلة مع ملفّو
  // وأدوارو وصلاحياتو ومزوّدو ومواطنو. قبل كانت ثلاث رحلات متتابعة، توّا وحدة.
  const client = await authClient()
  const { data: verified } = await client.auth.getClaims()
  noteSigning(verified?.header?.alg)
  const claims = verified?.claims
  const userId = typeof claims?.sub === 'string' ? claims.sub : null
  const sessionId = typeof claims?.session_id === 'string' ? claims.session_id : null
  if (!userId || !sessionId) return null

  const { state, profile, roleRows, permissionRows, supplier, citizen, taskRows } = await readSessionRows(sessionId, userId)
  // جلسة خرج منها ولّا تسكّرت، حساب ممسوح ولّا موقوف: كأنّو ما دخلش
  if (!state?.alive) return null
  if (!profile || profile.status !== 'active') return null

  const roles: string[] = []
  for (const row of roleRows) {
    if (row.roles) roles.push(row.roles.code)
  }
  // صلاحية قُسّمت لا تُحمل في الجلسة: لا مسار في الكود يفتح بها باباً
  const permissions = new Set<string>()
  for (const row of permissionRows) {
    if (!RETIRED_PERMISSIONS.includes(row.permission_code)) permissions.add(row.permission_code)
  }

  // الحساب الواحد (26/11/2026، صاحب المشروع: «the same account can be a cleint an admin a copmy it dose not
  // matterr»): الفضاءات تُحسب بما هو مربوط بالحساب، موش بنوعو. الشركة: سطرها في suppliers بهذا الحساب ودور
  // المزوّد (supplier.self). ملفّ الحريف: سطرو في citizens بهذا الحساب. الإدارة: نوع الحساب «فريق»، كيما قبل.
  // كلّ سطر مربوط بـuser_id (unique): حساب واحد، شركة وحدة، ملفّ حريف واحد — ما يتصرّف حدّ باسم شركة غيرو.
  const company = supplier && permissions.has('supplier.self') ? supplier : null
  const supplierId: string | null = (company?.id as string | undefined) ?? null
  const supplierStatus: Session['supplierStatus'] = (company?.status as Session['supplierStatus'] | undefined) ?? null
  const citizenId: string | null = (citizen?.id as string | undefined) ?? null

  return {
    userId: profile.id,
    kind: profile.kind,
    fullName: profile.full_name,
    email: profile.email,
    roles,
    permissions,
    supplierId,
    supplierStatus,
    house: company?.is_house === true,
    citizenId,
    // من القاعدة في كلّ طلب (auth.users): تبديل الكلمة يرفع العلامة فوراً
    mustChangePassword: state.temp_password === true,
    displayPrefs: profile.display_prefs ?? null,
    tasks: taskRows
      .filter((r) => isTacheKey(r.task))
      .map((r) => ({ task: r.task as TaskGrant['task'], projectId: r.project_id })),
  }
})

/** الصفحة التي يُرسَل إليها كلّ صنف بعد الدخول */
export function homeOf(session: Session, locale: Locale): string {
  // حساب مهام برك (07/12/2026): بيتو شاشات مهامو
  if (tasksOnly(session)) return `/${locale}/tache`
  if (session.kind === 'staff') return `/${locale}/admin`
  if (session.kind === 'supplier') return `/${locale}/fournisseur`
  if (session.kind === 'citizen') return `/${locale}/client`
  return `/${locale}`
}

/**
 * أدوار الفريق متاع الحساب، بترتيبها (تحت الاسم في الإدارة، وفي «اليوم»): تتقرا مرّة وحدة في الطلب (V4، 07/12).
 * دور «مزوّد» متاع شركتو (الحساب الواحد، 26/11/2026) موش منها: يبان في «فضاءاتك».
 */
export const getStaffRoleNames = cache(async (): Promise<{ name_ar: string; name_fr: string }[]> => {
  const session = await getSession()
  const staffRoles = (session?.roles ?? []).filter((r) => (STAFF_ROLES as readonly string[]).includes(r))
  if (!staffRoles.length) return []
  const { data } = await sb().from('roles').select('name_ar, name_fr, sort').in('code', staffRoles).order('sort')
  return (data ?? []) as { name_ar: string; name_fr: string }[]
})

/**
 * موظّف، وله هذه الصلاحية (إن طُلبت). غيره يُردّ: للدخول أو لصفحة المنع.
 *
 * من دخل بكلمة سرّ مؤقّتة يُحوَّل إلى «حسابي» من كلّ صفحة ومن كلّ عملية حتّى يختار كلمته.
 * `allowTemporary` لصفحة «حسابي» وعمليتها وهيكل الإدارة وحدها.
 */
export async function requireStaff(locale: Locale, permission?: Permission, options: { allowTemporary?: boolean } = {}): Promise<Session> {
  const session = await getSession()
  if (!session) redirect(`/${locale}/connexion`)
  // حساب مهام برك (07/12/2026): الإدارة الكلّ تردّو لشاشات مهامو — إلّا «حسابي» وقت لازمو يبدّل كلمة سرّ مؤقّتة
  if (tasksOnly(session) && !(session.kind === 'staff' && session.mustChangePassword && options.allowTemporary)) redirect(`/${locale}/tache`)
  if (session.kind !== 'staff') redirect(`/${locale}/interdit`)
  if (session.mustChangePassword && !options.allowTemporary) redirect(`/${locale}/admin/compte`)
  if (permission && !session.permissions.has(permission)) redirect(`/${locale}/interdit`)
  return session
}

/** أيّ صاحب حساب، مهما كان فضاؤه (الإشعارات، 21/11/2026): ما يخصّه يُقرأ بمعرّف جلسته وحده */
export async function requireSession(locale: Locale): Promise<Session> {
  const session = await getSession()
  if (!session) redirect(`/${locale}/connexion`)
  if (session.mustChangePassword && session.kind === 'staff') redirect(`/${locale}/admin/compte`)
  return session
}

/**
 * مزوّد له شركة. حالة الشركة (معلَّقة/موقوفة) تفحصها كلّ عملية بحسبها.
 * كونت منتوجات متاع الإدارة (22/12/2026) يهبّط المنتوجات برك: كلّ شاشة وكلّ عملية أخرى تردّو ليها، إلّا اللي تقول
 * `{ house: true }` — القاعدة هنا، موش في القائمة اللي تتخبّى.
 */
export async function requireSupplier(locale: Locale, options: { house?: boolean } = {}): Promise<Session & { supplierId: string }> {
  const session = await getSession()
  if (!session) redirect(`/${locale}/connexion`)
  if (session.mustChangePassword && session.kind === 'staff') redirect(`/${locale}/admin/compte`)
  // عضو من الفريق يهبّط منتوجات «اللَّبنة» من وسط الإدارة، موش من فضاء الشركات (22/12/2026)
  if (session.house && session.kind === 'staff') redirect(`/${locale}/admin/produits`)
  // الحساب الواحد (26/11/2026): شركة مربوطة بالحساب ودور المزوّد — حريف ولّا فريق عندو شركة يدخل فضاءها
  if (!session.supplierId || !session.permissions.has('supplier.self')) redirect(`/${locale}/interdit`)
  if (session.house && !options.house) redirect(`/${locale}/fournisseur/articles`)
  return session as Session & { supplierId: string }
}

/**
 * مواطن له ملفّ. يرى ملفّه هو ومطالبه هو: معرّف الملفّ يأتي من الجلسة
 * دائماً، ولا يُقرأ من نموذج ولا من عنوان.
 */
export async function requireCitizen(locale: Locale): Promise<Session & { citizenId: string }> {
  const session = await getSession()
  if (!session) redirect(`/${locale}/connexion`)
  if (session.mustChangePassword && session.kind === 'staff') redirect(`/${locale}/admin/compte`)
  // الحساب الواحد (26/11/2026): ملفّ حريف مربوط بالحساب — عضو فريق ولّا شركة عندهم ملفّ يدخلوه. ما عندوش؟
  // «افتح فضاء الحريف» في نفس الحساب (الدفعة الثانية)، موش «ممنوع»
  if (!session.citizenId) redirect(`/${locale}/client/inscription`)
  return session as Session & { citizenId: string }
}

// الفضاءات وتضارب المصالح (الحساب الواحد، 26/11/2026): دوالّ بلا قاعدة، في lib/spaces.ts باش تتجرّب
export { ownCompany, spaceHref, spaceLinks, spacesOf, type SpaceKey } from '@/lib/spaces'
