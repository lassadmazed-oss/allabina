/**
 * PGRST303 (أوديت 06/12/2026): مرّتين في نهار وحد، Supabase رفض مفتاح الخادم («JWT claims») — مرّة رجّعت صفحة
 * منتوج 500 لزائر حقيقي، ومرّة فشل تجديد كاش «لبنة بلبنة». الطلب يترفض قبل ما يتنفّذ، فمحاولة ثانية وحدة بعد
 * شويّة ما تكتب شيء مرّتين. على قراية وكتابة القاعدة (‎/rest/v1/‎) برك، وكي الجواب فيه PGRST303 برك.
 */

export const PGRST303_RETRY_DELAY_MS = 250

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

const urlOf = (input: RequestInfo | URL): string => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)

/** يلفّ fetch: جواب 401 من ‎/rest/v1/‎ فيه PGRST303 ← محاولة ثانية وحدة. أيّ جواب آخر يرجع كيف ما هو */
export function retryOnPgrst303(base: FetchLike = (input, init) => fetch(input, init), delayMs = PGRST303_RETRY_DELAY_MS): FetchLike {
  return async (input, init) => {
    const res = await base(input, init)
    if (res.status !== 401 || !urlOf(input).includes('/rest/v1/')) return res
    const body = await res
      .clone()
      .text()
      .catch(() => '')
    if (!body.includes('PGRST303')) return res
    console.warn('PGRST303: محاولة ثانية', urlOf(input).split('?')[0])
    await new Promise((resolve) => setTimeout(resolve, delayMs))
    return base(input, init)
  }
}
