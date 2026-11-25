import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE_OPTIONS } from './lib/session-cookie'

/**
 * شغلان فقط:
 * 1. كلّ مسار يبدأ بلغة: «/admin» ← «/ar/admin». العربية هي الافتراضية.
 * 2. في الفضاءات المحميّة، وفي كلّ صفحة لمن عندو جلسة، تجديد جلسة التوثيق — مكوّنات الخادم لا تكتب كعكات.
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

  const isProtected = PROTECTED.test(pathname)
  // البحث (25/11/2026): الصفحات العمومية تاخذ مسارها (للرابط الأصلي canonical، والعربية/الفرنسية hreflang) من
  // هذا الرأس في lib/seo.ts. الفضاءات المحميّة بلاه: ما تدخلش للبحث (noindex). يتبنى من رؤوس الطلب كي يتحضّر،
  // باش الكعكة المجدّدة (تحت) تمشي معاه للصفحة.
  const next = () => {
    const headers = new Headers(request.headers)
    if (!isProtected) headers.set('x-labina-path', pathname)
    return NextResponse.next({ request: { headers } })
  }

  // السرعة (الدفعة الرابعة، 25/11/2026): الصفحات العمومية زادة، كي يكون الزائر داخل بحسابو. قبل، رمز الدخول كي
  // يوفى (ساعة) الخادم يجدّدو في كلّ صفحة عمومية وما ينجّمش يكتبو (مكوّنات الخادم ما تكتبش كعكات) — فيعاود يجدّد
  // في الصفحة اللي بعدها: قرابة 250 ms زايدة على كلّ صفحة لصاحب الحساب (قيست على الموقع). الزائر بلا حساب ما يدفع شيء.
  const signedIn = request.cookies.getAll().some((c) => c.name.startsWith(SESSION_COOKIE_OPTIONS.name))
  const action = request.method === 'POST' && request.headers.has('next-action')
  if (!isProtected && !signedIn) return afterAction(next(), action)

  let response = next()
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return afterAction(response, action)

  const supabase = createServerClient(url, key, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value)
        response = next()
        for (const { name, value, options } of list) response.cookies.set(name, value, options)
      },
    },
  })
  // السرعة (25/11/2026): هنا نجدّدو الكعكة برك. getClaims يجدّد الجلسة كي تقرب تنتهي ويتثبّت من الإمضاء
  // بالمفتاح العمومي، بلا رحلة لخادم التوثيق. الجلسة نفسها تتثبّت من القاعدة في الصفحة (getSession في lib/auth.ts).
  await supabase.auth.getClaims()
  return afterAction(response, action)
}

/**
 * «حفظ» يرسم الصفحة مرّة وحدة (السرعة، الدفعة الرابعة، 25/11/2026).
 *
 * العملية ترجع لصفحتها بـ«?ok=…» (withFlash)، والخادم يبعث الصفحة الجديدة مع الجواب. Next يحفظها تحت العنوان بلا
 * «?…» (نوع AUTO)، ومن بعد يلوّج عليها بالعنوان كامل، ما يلقاهاش «كيما هي» (aliased)، فيعاود يطلبها من الخادم:
 * كلّ «حفظ» كانت الصفحة تترسم فيه مرّتين (prefetch-cache-utils.js، server-action-reducer.js في Next 15.5).
 * العلامة x-nextjs-prerender على جواب العملية تخلّيه يحفظها كاملة بعنوانها كامل (نوع FULL) — ما تُستعمل في
 * المتصفّح كان لهالاختيار برك (server-action-reducer: kind = isPrerender ? FULL : AUTO).
 */
function afterAction(response: NextResponse, action: boolean): NextResponse {
  if (action) response.headers.set('x-nextjs-prerender', '1')
  return response
}

export const config = {
  // كلّ شيء إلّا ملفّات Next والـAPI والملفّات الثابتة
  matcher: ['/((?!_next/|api/|.*\\.[a-zA-Z0-9]+$).*)'],
}
