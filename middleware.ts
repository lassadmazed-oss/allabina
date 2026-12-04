import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { ACCOUNT_HINT_COOKIE, BASKET_COOKIE_NAME, hintChange } from './lib/account-hint'
import { isAreaBand } from './lib/models'
import { SESSION_COOKIE_OPTIONS } from './lib/session-cookie'

/**
 * أشغال قليلة:
 * 1. كلّ مسار يبدأ بلغة: «/admin» ← «/ar/admin». العربية هي الافتراضية.
 * 2. في الفضاءات المحميّة، وفي كلّ صفحة لمن عندو جلسة، تجديد جلسة التوثيق — مكوّنات الخادم لا تكتب كعكات.
 * 3. علامة «عندو حساب ولّا سلّة» المقروءة (lib/account-hint.ts) للصفحات العمومية المخبّية.
 * 4. «/modeles?s=…» يتبعث من نسختو المخبّية «/modeles/s/…» (العنوان في المتصفّح ما يتبدّلش).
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
  // الطلب يتبنى من رؤوسو كي يتحضّر الجواب، باش الكعكة المجدّدة (تحت) تمشي معاه للصفحة. قبل (حتّى 04/12/2026) كان
  // يزيد رأس x-labina-path للبحث؛ توّا كلّ صفحة تعطي مسارها هي (pageSeo)، باش الصفحات العمومية تتخبّى.
  const band = modelsBand(request)
  const next = () => {
    const init = { request: { headers: new Headers(request.headers) } }
    if (!band) return NextResponse.next(init)
    // نفس الرابط بلا «s» (يقعد _rsc متاع التنقّل داخل الموقع)
    const url = request.nextUrl.clone()
    url.pathname = `/${first}/modeles/s/${band}`
    url.searchParams.delete('s')
    return NextResponse.rewrite(url, init)
  }

  // السرعة (الدفعة الرابعة، 25/11/2026): الصفحات العمومية زادة، كي يكون الزائر داخل بحسابو. قبل، رمز الدخول كي
  // يوفى (ساعة) الخادم يجدّدو في كلّ صفحة عمومية وما ينجّمش يكتبو (مكوّنات الخادم ما تكتبش كعكات) — فيعاود يجدّد
  // في الصفحة اللي بعدها: قرابة 250 ms زايدة على كلّ صفحة لصاحب الحساب (قيست على الموقع). الزائر بلا حساب ما يدفع شيء.
  const signedIn = request.cookies.getAll().some((c) => c.name.startsWith(SESSION_COOKIE_OPTIONS.name))
  const action = request.method === 'POST' && request.headers.has('next-action')
  const done = (response: NextResponse) => withHint(afterAction(response, action), request, signedIn)
  if (!isProtected && !signedIn) return done(next())

  let response = next()
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return done(response)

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
  return done(response)
}

/** «/ar/modeles?s=medium» ← «medium» (فرز النماذج بالمساحة): الصفحة المخبّية متاعو. فرز غالط: الصفحة الكاملة كيف قبل */
function modelsBand(request: NextRequest): string | null {
  if (!/^\/(ar|fr)\/modeles\/?$/.test(request.nextUrl.pathname)) return null
  const band = request.nextUrl.searchParams.get('s')
  return band && isAreaBand(band) ? band : null
}

/** العلامة المقروءة «عندو حساب ولّا سلّة» (lib/account-hint.ts): تتحطّ ولّا تتنحّى كي تتبدّل برك */
function withHint(response: NextResponse, request: NextRequest, signedIn: boolean): NextResponse {
  const change = hintChange(signedIn, request.cookies.has(BASKET_COOKIE_NAME), request.cookies.get(ACCOUNT_HINT_COOKIE)?.value === '1')
  if (change === 'set') {
    response.cookies.set(ACCOUNT_HINT_COOKIE, '1', { path: '/', sameSite: 'lax', secure: process.env.NODE_ENV === 'production', httpOnly: false, maxAge: 60 * 60 * 24 * 30 })
  } else if (change === 'clear') {
    response.cookies.delete(ACCOUNT_HINT_COOKIE)
  }
  return response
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
