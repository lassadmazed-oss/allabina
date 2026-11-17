import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { SESSION_COOKIE } from './session-cookie'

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

let admin: SupabaseClient | null = null

export function sb(): SupabaseClient {
  admin ??= createClient(env('SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  return admin
}

export async function authClient() {
  const store = await cookies()
  return createServerClient(env('SUPABASE_URL'), env('SUPABASE_PUBLISHABLE_KEY'), {
    cookieOptions: { name: SESSION_COOKIE },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options)
        } catch {
          // من مكوّن خادم لا تُكتب الكعكات؛ الـmiddleware هو من يجدّد الجلسة
        }
      },
    },
  })
}
