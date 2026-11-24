/**
 * Cloudflare Turnstile — الجزء النقيّ (24/11/2026، «إيه، ابدا بـ Turnstile»): تثبّت خفيّ إنّو اللي يبعث
 * الفورم إنسان موش روبوت، فوق الخانة المخبّية والحدود (lib/form-limits.ts).
 *
 * مسكّر ما دام المفتاحين موش موجودين: NEXT_PUBLIC_TURNSTILE_SITE_KEY (عمومي، يتكتب في الصفحة مع البناء)
 * وTURNSTILE_SECRET_KEY (سرّي، للخادم وحدو). مفتاح واحد بلا الآخر: مسكّر — لا فورم يطلب تثبّت ما يتحلّش.
 * المفتاحين يجيو من حساب Cloudflare متاع صاحب الموقع.
 */

/** الخانة اللي يزيدها Turnstile في الفورم وحدو */
export const TURNSTILE_FIELD = 'cf-turnstile-response'
export const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
export const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com'

export function turnstileOn(env: Record<string, string | undefined>): boolean {
  return !!(env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '').trim() && !!(env.TURNSTILE_SECRET_KEY ?? '').trim()
}

/** ردّ Cloudflare: success صريح وحدو يقبل */
export function turnstilePassed(reply: unknown): boolean {
  return typeof reply === 'object' && reply !== null && (reply as { success?: unknown }).success === true
}

/** الرمز كما يجي من الفورم: نصّ، موش فارغ، وموش طويل بلا معنى (Cloudflare: 2048 حرف على الأكثر) */
export function tokenOf(form: FormData): string | null {
  const raw = form.get(TURNSTILE_FIELD)
  const token = typeof raw === 'string' ? raw.trim() : ''
  return token && token.length <= 2048 ? token : null
}
