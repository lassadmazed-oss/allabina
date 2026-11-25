import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { siteUrl } from '@/lib/emails'
import { toLocale } from '@/lib/i18n'
import { metaDialog, metaReady } from '@/lib/meta'

/**
 * «اربط فيسبوك وإنستغرام» (25/11/2026): لمسؤول النشر والمونتاج وحدو. رمز عشوائي يتحفظ في كوكي مخبّي (10 دقايق)
 * ويمشي مع فيسبوك؛ كي يرجع لازم يكون هو بالضبط — هكّا حدّ ما ينجّم يربط حسابو بالمنصّة من غير ما يدخل هو.
 */
const STATE_COOKIE = 'labina-meta-state'

export async function GET(request: Request) {
  const locale = toLocale(new URL(request.url).searchParams.get('locale'))
  const montage = `${siteUrl()}/${locale}/admin/montage`
  const session = await getSession()
  if (!session) return new Response(null, { status: 401 })
  if (session.kind !== 'staff' || !session.permissions.has('media.publish')) return NextResponse.redirect(`${siteUrl()}/${locale}/interdit`)
  if (!metaReady()) return NextResponse.redirect(`${montage}?err=meta_unavailable`)

  const state = randomBytes(24).toString('base64url')
  const res = NextResponse.redirect(metaDialog(state))
  res.cookies.set(STATE_COOKIE, `${state}.${locale}`, { httpOnly: true, secure: true, sameSite: 'lax', path: '/api/meta', maxAge: 600 })
  return res
}
