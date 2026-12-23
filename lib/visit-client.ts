/**
 * التسجيل في المتصفّح («الإحصائيات»، 23/12/2026). صغير ومأخّر: الصفحة تتحلّ وتتقرا قبل، والرسالة تمشي من بعد
 * (sendBeacon، ما يستنّاها حتّى شيء). ما يحطّ شيء في الجهاز: لا كعكة، لا ذاكرة — كلّ شيء هنا يموت مع النافذة.
 *
 *   · كلّ صفحة: رقمها ومسارها، ووقت الصفحة اللي قبلها (الوقت اللي كانت فيه ظاهرة برك).
 *   · noteVisit('sim_done'): فعل من صفحة (المحاكي، الحاسبة). الضغط على رقم الهاتف وواتساب يتسجّل وحدو.
 */
import type { BeaconEvent, VisitEvent } from '@/lib/visits'

const URL_ = '/api/visite'
/** صفحة قعدت أقلّ من هذا (تحويلة) ما تتحسبش */
const SETTLE_MS = 900

type Here = { id: string; path: string; sent: boolean; seconds: number; since: number | null; told: number }

let on = false
/** المتصفّح طلب ما نسجّلوش (GPC)، ولّا برنامج */
let refused = false
let here: Here | null = null
/** آخر صفحة وصلت للخادم في النافذة هذي */
let last: Here | null = null
let first = true
let timer = 0
let queue: BeaconEvent[] = []
/** نفس الفعل مرّتين في عشرة ثواني (ضغط مرّتين) = مرّة */
let noted = { what: '', at: -Infinity }

const newId = (): string => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

const now = () => performance.now()
/** الثواني اللي الصفحة كانت فيهم ظاهرة، لتوّا */
const spent = (p: Here): number => Math.round((p.seconds + (p.since === null ? 0 : now() - p.since)) / 1000)
const pause = (p: Here | null) => {
  if (p && p.since !== null) {
    p.seconds += now() - p.since
    p.since = null
  }
}

function origin(): Record<string, unknown> {
  const q = new URLSearchParams(window.location.search)
  let ref: string | undefined
  try {
    ref = document.referrer ? new URL(document.referrer).hostname : undefined
  } catch {
    ref = undefined
  }
  return {
    r: ref,
    u: q.get('utm_source')?.slice(0, 60) || undefined,
    k: q.has('fbclid') ? 'fb' : q.has('gclid') ? 'g' : undefined,
    a: document.documentElement.classList.contains('in-app') ? 1 : undefined,
  }
}

function send(): void {
  window.clearTimeout(timer)
  timer = 0
  const view = here && !here.sent ? here : null
  const from = last
  const seconds = from ? spent(from) : 0
  const more = from !== null && seconds > from.told
  if (!view && !more && queue.length === 0) return
  if (!view && !from) return
  const body: Record<string, unknown> = {
    ...(view ? { i: view.id, p: view.path, ...(first ? origin() : {}) } : {}),
    ...(from ? { c: from.id, t: more ? seconds : 0 } : {}),
    ...(queue.length > 0 ? { e: queue.splice(0, 20) } : {}),
    d: `${screen.width}x${screen.height}x${window.devicePixelRatio}|${navigator.language}`.slice(0, 60),
  }
  if (from) from.told = Math.max(from.told, seconds)
  if (view) {
    view.sent = true
    last = view
    first = false
  }
  try {
    const text = JSON.stringify(body)
    if (!navigator.sendBeacon?.(URL_, text)) void fetch(URL_, { method: 'POST', body: text, keepalive: true }).catch(() => {})
  } catch {
    /* التسجيل ما يوقّف حتّى شيء */
  }
}

const later = (ms: number) => {
  if (!timer) timer = window.setTimeout(send, ms)
}

/** صفحة جديدة على الشاشة */
export function seen(path: string): void {
  if (!on || here?.path === path) return
  pause(here)
  here = { id: newId(), path, sent: false, seconds: 0, since: document.visibilityState === 'visible' ? now() : null, told: 0 }
  window.clearTimeout(timer)
  timer = 0
  later(SETTLE_MS)
}

/** فعل من الصفحة: يمشي مع الرسالة الجاية */
export function noteVisit(n: VisitEvent, s?: string): void {
  const what = `${n} ${s ?? ''}`
  if (refused || queue.length >= 40 || (noted.what === what && now() - noted.at < 10_000)) return
  noted = { what, at: now() }
  queue.push(s ? { n, s } : { n })
  // أوّل ما تتحلّ الصفحة، المحاكي يقول سؤالو الأوّل قبل ما يبدا التسجيل: يستنّى في الطابور
  if (on) later(SETTLE_MS)
}

/** النافذة تتخبّى ولّا تتسكّر: الصفحة اللي مازالت ما مشاتش (خرج فيسع)، ومن بعدها وقتها */
function leave(): void {
  pause(here)
  send()
  send()
}

/** يبدا مرّة وحدة. متصفّح يطلب «ما تتبّعنيش» (GPC) ولّا برنامج: ما يتسجّل شيء. */
export function startVisits(): () => void {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean }
  if (nav.webdriver || nav.globalPrivacyControl) {
    refused = true
    queue = []
    return () => {}
  }
  on = true
  const hidden = () => {
    if (document.visibilityState === 'hidden') leave()
    else if (here && here.since === null) here.since = now()
  }
  const tap = (e: MouseEvent) => {
    const href = (e.target as Element | null)?.closest?.('a[href]')?.getAttribute('href') ?? ''
    if (href.startsWith('tel:')) noteVisit('call')
    else if (/^(https?:\/\/(wa\.me|api\.whatsapp\.com)\/|whatsapp:)/.test(href)) noteVisit('whatsapp')
    else if (href.startsWith('mailto:')) noteVisit('email')
  }
  document.addEventListener('visibilitychange', hidden)
  window.addEventListener('pagehide', leave)
  document.addEventListener('click', tap, true)
  return () => {
    on = false
    document.removeEventListener('visibilitychange', hidden)
    window.removeEventListener('pagehide', leave)
    document.removeEventListener('click', tap, true)
  }
}
