import 'server-only'
import { headers } from 'next/headers'
import { TURNSTILE_VERIFY_URL, tokenOf, turnstileOn, turnstilePassed } from '@/lib/turnstile-core'

/**
 * التثبّت من Turnstile في الخادم (24/11/2026). مسكّر (المفتاحين موش موجودين): يتقبل كيما قبل.
 *
 * محلول: الفورم بلا رمز، ولّا Cloudflare قال «لا» — يترفض. Cloudflare ما جاوبش (انقطاع، أكثر من 5 ثواني):
 * يتقبل — الخانة المخبّية والحدود باقيين، وما نحبسوش حريف حقيقي على انقطاع عند غيرنا. السرّ ما يتطبعش
 * وما يتسجّلش.
 */
export async function humanCheck(form: FormData): Promise<boolean> {
  if (!turnstileOn(process.env)) return true
  const token = tokenOf(form)
  if (!token) return false
  const body = new URLSearchParams({ secret: (process.env.TURNSTILE_SECRET_KEY ?? '').trim(), response: token })
  const ip = ((await headers()).get('x-forwarded-for') ?? '').split(',')[0]?.trim()
  if (ip) body.set('remoteip', ip)
  try {
    const res = await fetch(TURNSTILE_VERIFY_URL, { method: 'POST', body, signal: AbortSignal.timeout(5000), cache: 'no-store' })
    if (!res.ok) return true
    return turnstilePassed(await res.json())
  } catch {
    return true
  }
}
