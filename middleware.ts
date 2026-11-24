import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE_OPTIONS } from './lib/session-cookie'

/**
 * شغلان فقط:
 * 1. كلّ مسار يبدأ بلغة: «/admin» ← «/ar/admin». العربية هي الافتراضية.
 * 2. في الفضاءات المحميّة، تجديد جلسة التوثيق — مكوّنات الخادم لا تكتب كعكات.
 *
 * الصلاحيات لا تُفحص هنا: تُفحص في كلّ صفحة وكلّ عملية (lib/auth.ts)،
 * حيث تُقرأ من القاعدة.
 */

const LOCALES = ['ar', 'fr']
const PROTECTED = /^\/(ar|fr)\/(admin|fournisseur|citoyen|connexion)(\/|$)/

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const first = pathname.split('/')[1] ?? ''

  if (!LOCALES.includes(first)) {
    const url = request.nextUrl.clone()
    url.pathname = `/ar${pathname === '/' ? '' : pathname}`
    return NextResponse.redirect(url)
  }

  if (!PROTECTED.test(pathname)) return NextResponse.next()

  let response = NextResponse.next({ request })
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return response

  const supabase = createServerClient(url, key, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of list) response.cookies.set(name, value, options)
      },
    },
  })
  await supabase.auth.getUser()
  return response
}

export const config = {
  // كلّ شيء إلّا ملفّات Next والـAPI والملفّات الثابتة
  matcher: ['/((?!_next/|api/|.*\\.[a-zA-Z0-9]+$).*)'],
}
