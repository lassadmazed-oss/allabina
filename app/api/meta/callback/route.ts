import { timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { siteUrl } from '@/lib/emails'
import { toLocale } from '@/lib/i18n'
import { exchangeCode, listPages, sealToken } from '@/lib/meta'
import { pickPage } from '@/lib/meta-core'
import { revalidatePath } from '@/lib/revalidate'
import { sb } from '@/lib/supabase'

/**
 * الرجوع من فيسبوك بعد «اربط» (25/11/2026). الرمز لازم يطابق الكوكي، والجلسة لازم تكون لمسؤول النشر. ثمّ: مفتاح طويل ←
 * صفحة «Al Labina» ومفتاحها ← يتحفظ مشفّراً. لا مفتاح يمشي للمتصفّح، ولا يتسجّل في حتّى بلاصة.
 */
const STATE_COOKIE = 'labina-meta-state'

const same = (a: string, b: string): boolean => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y)
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const jar = await cookies()
  const [state = '', rawLocale = ''] = (jar.get(STATE_COOKIE)?.value ?? '').split('.')
  const locale = toLocale(rawLocale)
  const back = (query: string) => {
    const res = NextResponse.redirect(`${siteUrl()}/${locale}/admin/montage?${query}`)
    res.cookies.set(STATE_COOKIE, '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/api/meta', maxAge: 0 })
    return res
  }

  const session = await getSession()
  if (!session) return new Response(null, { status: 401 })
  if (session.kind !== 'staff' || !session.permissions.has('media.publish')) return back('err=forbidden')
  if (!same(state, url.searchParams.get('state') ?? '')) return back('err=meta_state')
  const code = url.searchParams.get('code')
  if (url.searchParams.get('error') || !code) return back('err=meta_denied')

  const user = await exchangeCode(code)
  if (!user.ok) {
    console.error('meta exchange', user.error)
    return back('err=meta_failed')
  }
  const pages = await listPages(user.data.token)
  if (!pages.ok) {
    console.error('meta pages', pages.error)
    return back('err=meta_failed')
  }
  const page = pickPage(pages.data)
  if (!page) return back('err=meta_no_page')

  const ig = page.instagram_business_account ?? null
  const { error } = await sb()
    .from('meta_connection')
    .upsert({
      id: 1,
      page_id: page.id,
      page_name: page.name.slice(0, 200),
      page_token_enc: sealToken(page.access_token),
      ig_user_id: ig?.id ?? null,
      ig_username: ig?.username?.slice(0, 100) ?? null,
      user_token_expires_at: user.data.expiresAt,
      connected_by: session.userId,
      connected_at: new Date().toISOString(),
    })
  if (error) {
    console.error('meta save', error.message)
    return back('err=generic')
  }
  await audit(session, 'meta.connect', 'meta_connection', '1', { after: { page_id: page.id, page_name: page.name, instagram: ig?.username ?? null } })
  revalidatePath(`/${locale}/admin/montage`, 'layout')
  return back('ok=meta_connected')
}
