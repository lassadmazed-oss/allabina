import { cookies } from 'next/headers'
import { isSessionCookie } from '@/lib/ds/remember'
import { keyHash } from '@/lib/form-limits'
import { authClient, sb } from '@/lib/supabase'
import { deviceOf, isBot, parseBeacon, seenPage, sourceOf } from '@/lib/visits'

export const dynamic = 'force-dynamic'

/** رسالة «خرج» تنجم توصل قبل رسالة «دخل» متاع نفس الصفحة (زوز خوادم): نستنّاو ونعاودو، وإلّا الوقت يضيع */
const AGAIN_MS = [1200, 3500]
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

const done = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })

const header = (h: Headers, name: string, max: number): string | null => {
  const raw = h.get(name)
  if (!raw) return null
  try {
    return decodeURIComponent(raw).trim().slice(0, max) || null
  } catch {
    return null
  }
}

/** صاحب الجلسة، بالإمضاء متاعها برك (بلا قراءة من القاعدة). بلا كعكة جلسة: ما نسألوش أصلاً. */
async function accountOf(): Promise<string | null> {
  try {
    if (!(await cookies()).getAll().some((c) => isSessionCookie(c.name))) return null
    const { data } = await (await authClient()).auth.getClaims()
    return typeof data?.claims?.sub === 'string' ? data.claims.sub : null
  } catch {
    return null
  }
}

/**
 * زيارة («الإحصائيات»، 23/12/2026): المتصفّح يبعث الصفحة اللي تحلّت ووقت اللي قبلها (lib/visit-client.ts). يرجّع 204
 * ديما، حتّى كي ما يتسجّل شيء: التسجيل ما يوقّف حتّى صفحة.
 *
 * عنوان الشبكة ما يتخزّنش: يدخل في بصمة (keyHash) تتخلط في القاعدة بملح يتبدّل كلّ نهار ويتمسح في الغد.
 */
export async function POST(request: Request): Promise<Response> {
  const h = request.headers
  const ua = h.get('user-agent') ?? ''
  if (process.env.VERCEL_ENV === 'preview' || isBot(ua)) return done()
  // من صفحات الموقع برك
  const site = h.get('sec-fetch-site')
  const host = (h.get('host') ?? '').toLowerCase()
  let from = ''
  try {
    from = new URL(h.get('origin') ?? '').host.toLowerCase()
  } catch {
    from = ''
  }
  if ((site && site !== 'same-origin') || (from && from !== host) || (!site && !from)) return done()

  if (Number(h.get('content-length') ?? 0) > 4000) return done()
  const b = parseBeacon(await request.text())
  if (!b) return done()
  const page = b.view ? seenPage(b.view.path) : null
  if (b.view && !page) return done()

  const { device, os, browser } = deviceOf(ua)
  const ip = (h.get('x-vercel-forwarded-for') ?? h.get('x-real-ip') ?? h.get('x-forwarded-for') ?? '').split(',')[0].trim()
  const country = header(h, 'x-vercel-ip-country', 2)
  try {
    const record = {
      p_who: keyHash(`visite|${ip}|${ua}|${b.trait}`),
      // وقت الخروج ما يحتاجش الحساب: ما نقراوش الجلسة (ولا نجدّدوها) كي النافذة تتسكّر
      p_user: b.view ? await accountOf() : null,
      p_view: b.view?.id ?? null,
      p_page: page?.page ?? null,
      p_item: page?.item ?? null,
      p_prev: b.prev,
      p_prev_seconds: b.seconds,
      p_events: b.events.length > 0 ? b.events : null,
      p_source: sourceOf({ ref: b.ref, utm: b.utm, click: b.click, app: b.app, ua, own: host.replace(/:\d+$/, '') }),
      p_device: device,
      p_os: os,
      p_browser: browser,
      p_country: country && /^[A-Z]{2}$/.test(country) ? country : null,
      p_region: header(h, 'x-vercel-ip-country-region', 3),
      p_city: header(h, 'x-vercel-ip-city', 60),
      p_locale: b.view ? b.view.path.slice(1, 3) : null,
    }
    let { data, error } = await sb().rpc('site_visit_record', record)
    for (const ms of AGAIN_MS) {
      if (error || data !== false) break
      await wait(ms)
      // الصفحة الجديدة وأفعالها تسجّلو من أوّل مرّة: الباقي وقت اللي قبلها برك
      const rest = b.view ? { ...record, p_user: null, p_view: null, p_page: null, p_item: null, p_events: null } : record
      ;({ data, error } = await sb().rpc('site_visit_record', rest))
    }
    if (error) console.warn(`[visite] ${error.code}`)
  } catch {
    console.warn('[visite] failed')
  }
  return done()
}
