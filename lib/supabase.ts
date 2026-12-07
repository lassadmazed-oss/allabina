import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { retryOnPgrst303 } from './retry-fetch'
import { SESSION_COOKIE_OPTIONS } from './session-cookie'
import { SHORT_SESSION_COOKIE, sessionOnly } from './ds/remember'

/**
 * عميلان، ولكلٍّ شغله:
 *
 * - `sb()` بالمفتاح السرّي: يقرأ ويكتب كلّ شيء، **من الخادم وحده**، وبعد
 *   فحص الصلاحية في الشفرة (lib/auth.ts). RLS مفعَّل بلا سياسات، فلا طريق
 *   آخر إلى البيانات.
 * - `authClient()` بالمفتاح العمومي: للتوثيق فقط (دخول، خروج، من أنا).
 *
 * لا مفتاح منهما يحمل NEXT_PUBLIC: المتصفّح لا يكلّم القاعدة مباشرةً أبداً.
 */

function env(name: string): string {
  const v = process.env[name]
  if (!v) throw new Error(`${name} غير معرَّف — راجع .env.example`)
  return v
}

/**
 * المخطّط (schema) الذي تسكنه جداولنا. `public` افتراضاً. وعلى مشروع Supabase
 * يحمل منصّة أخرى — الموقع القديم، وله جداول بنفس الأسماء — تسكن جداولنا
 * مخطّطاً خاصّاً بها: SUPABASE_DB_SCHEMA=v1 (docs/PLAN.md «النشر»).
 */
export function dbSchema(): string {
  const schema = process.env.SUPABASE_DB_SCHEMA?.trim() || 'public'
  if (!/^[a-z][a-z0-9_]{0,30}$/.test(schema)) throw new Error('SUPABASE_DB_SCHEMA: اسم مخطّط غير صالح')
  return schema
}

let admin: SupabaseClient | null = null

export function sb(): SupabaseClient {
  admin ??= createClient(env('SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), {
    // الاسم يأتي من البيئة لا من الأنواع: العميل يُعامَل كعميل `public`
    db: { schema: dbSchema() as 'public' },
    auth: { persistSession: false, autoRefreshToken: false },
    // PGRST303 مرّة بمرّة (أوديت 06/12/2026): محاولة ثانية وحدة (lib/retry-fetch.ts)
    global: { fetch: retryOnPgrst303() },
  })
  return admin
}

export async function authClient() {
  const store = await cookies()
  return createServerClient(env('SUPABASE_URL'), env('SUPABASE_PUBLISHABLE_KEY'), {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          // «ما تخلّينيش داخل» (V4، 07/12/2026): الجلسة القصيرة تقعد قصيرة كي تتجدّد من /api (كيما الـmiddleware)؛
          // الكعكة الفارغة (مسح) تخلّي مدّتها 0
          const short = store.has(SHORT_SESSION_COOKIE)
          for (const { name, value, options } of list) store.set(name, value, short && value ? sessionOnly(options) : options)
        } catch {
          // من مكوّن خادم لا تُكتب الكعكات؛ الـmiddleware هو من يجدّد الجلسة
        }
      },
    },
  })
}
