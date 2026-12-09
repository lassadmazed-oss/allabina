/**
 * باك-أوفيس الإدارة كيما «استوديو التصميم» (صاحب المشروع، 07/12/2026: «اعملها بالضبط … التنظيم والوظائف وكيفاش تخدم»،
 * A1–A7 في public/pitch/design-proposal.html). الدوال الصافية، بلا قاعدة — تتجرّب وحدها (tests/espaces-admin.test.ts).
 */
import type { FileStage, NextAction } from '@/lib/project-file'
import type { Locale } from '@/lib/i18n'

// ─────────────────────────────────────────── مراحل الشريك المحتمل

/** مراحل مفتوحة (الخطوة الجاية تتحسب فيها): المسار بلا «مفعّل»، بلا المؤجّل والمرفوض */
export const OPEN_STAGES = ['new', 'qualified', 'contacted', 'meeting', 'agreed', 'invited', 'review'] as const
/** «شركاء في المتابعة»: تعدّاو «جديد» وما وصلوش للتفعيل */
export const FOLLOW_STAGES = ['qualified', 'contacted', 'meeting', 'agreed', 'invited', 'review'] as const
/** «قريب التفعيل»: الدعوة تبعثت ولّا البيانات قيد المراجعة */
export const NEAR_STAGES = ['invited', 'review'] as const

/** أوّل نهار في الشهر متاع تاريخ ISO */
export const monthStartOf = (iso: string): string => `${iso.slice(0, 7)}-01`

// ─────────────────────────────────────────── A1 · الدور

export type AdminRole = 'director' | 'commercial' | 'chief' | 'team'

/**
 * الجملة متاع «الخطوة الجاية اليوم» حسب الدور: المدير يصادق (الديفي ولّا الحسابات)، الكوميرسيال يتّبع الشركاء بلا
 * حضائر، ورئيس الحضيرة يدخل الحضائر بلا الكاتالوج. الباقي «الفريق».
 */
export function adminRoleOf(has: (p: string) => boolean): AdminRole {
  if (has('users.manage') || has('estimates.validate') || has('sites.all')) return 'director'
  if (has('sites.work') && !has('catalog.read')) return 'chief'
  if (has('suppliers.followup') || (has('suppliers.read') && !has('sites.work'))) return 'commercial'
  return 'team'
}

/** «ملفّات تستنّى ديفي»: الملفّ ما وصلش للعرض — المتري، الديفي، الأسوام، المصادقة، ولّا إعادة الخدمة */
export const AWAITING_DEVIS: readonly NextAction[] = ['metre_start', 'metre_finish', 'devis_make', 'prices_confirm', 'devis_submit', 'devis_validate', 'devis_rework', 'offer_rework']
export const awaitsDevis = (next: NextAction | null): boolean => !!next && AWAITING_DEVIS.includes(next)

// ─────────────────────────────────────────── A2 · شريط الشريك

export const PITCH_STEPS = ['stage', 'pack', 'contacts', 'invite', 'activation'] as const
export type PitchStep = (typeof PITCH_STEPS)[number]
export type StepState = 'done' | 'now' | 'later'

/**
 * الخطوات الخمسة في بطاقة الشريك (المرحلة ← عرض الباك ← الاتّصالات ← الدعوة ← التفعيل): كلّ خطوة تمّت ولّا لا من
 * المعطيات، والأولى اللي ما تمّتش هي «توّا». المرحلة تمّت كي تعدّى «جديد»؛ الباك كي يتكتب الباك المعروض؛ الاتّصالات
 * كي يجاوب مرّة على الأقلّ؛ الدعوة كي تتحضّر ولّا الشريك يتسجّل؛ التفعيل كي يولّي «مفعّل».
 */
export function pitchSteps(p: { status: string; offered_pack: string | null; reached: boolean; invited: boolean; linked: boolean; activated: boolean }): Record<PitchStep, StepState> {
  const done: Record<PitchStep, boolean> = {
    stage: p.status !== 'new',
    pack: !!p.offered_pack,
    contacts: p.reached,
    invite: p.invited || p.linked || ['invited', 'review', 'active'].includes(p.status),
    activation: p.status === 'active' || p.activated,
  }
  let now = false
  const out = {} as Record<PitchStep, StepState>
  for (const s of PITCH_STEPS) {
    if (done[s]) out[s] = 'done'
    else if (!now) {
      out[s] = 'now'
      now = true
    } else out[s] = 'later'
  }
  return out
}

/** العروض: المزوّد، المعماري، الحريف */
export type DeckKey = 'fournisseurs' | 'architectes' | 'client'
/** شاشات «العرض التفاعلي» في الإدارة (components/CommercialDeck.tsx، SLIDE_META) — الاختبار يحرس العدد */
export const DECK_SLIDES: Record<DeckKey, number> = { fournisseurs: 6, architectes: 5, client: 5 }

/** العرض اللي يناسب الشريك: المعماري والمعماري الداخلي ← المعماريين، والباقي ← المزوّدين */
export function deckFor(trade: string | null): DeckKey {
  return trade === 'architecte' || trade === 'architecteinterieur' ? 'architectes' : 'fournisseurs'
}

/** العرض ملء الشاشة للتابلات (public/presentations، allabina.site/presentations) بلغة الواجهة */
export function deckHref(deck: DeckKey, locale: Locale): string {
  return `/presentations/${locale === 'ar' ? `${deck}-ar` : deck}.html`
}

/** الـPDF الجاهز متاع نفس العرض (public/pitch) */
export function deckPdf(deck: DeckKey, locale: Locale): string {
  return `/pitch/allabina-${deck}-${locale}.pdf`
}

/**
 * الأسوام المكتوبة في العرض المطبوع (public/presentations/fournisseurs*.html، data-m): العرض صفحة ثابتة، فالجدول متاع
 * المالية يقارن بيها سوم القاعدة ويقول كان تطابق. الاختبار يحرس إنّها هي نفسها اللي في الملفّات.
 */
export const DECK_PRICES: Readonly<Record<string, number>> = { essentiel: 99, pro: 199, premium: 299 }

/** رسالة الواتساب الجاهزة (رابط wa.me برك — المنصّة ما تبعث شيء وحدها) */
export function pitchMessage(
  words: { waText: string; waPack: string; waInvite: string },
  v: { company: string; deck: string; pack: string | null; price: string | null; invite: string | null }
): string {
  const fill = (s: string, m: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => m[k] ?? '')
  let text = fill(words.waText, { company: v.company, deck: v.deck })
  if (v.pack && v.price) text += fill(words.waPack, { pack: v.pack, price: v.price })
  if (v.invite) text += fill(words.waInvite, { link: v.invite })
  return text.trim()
}

// ─────────────────────────────────────────── A3 · شريط الملفّ

/** الخطوات الخمسة: طلب جديد ← دراسة ومتري ← ديفي جاهز ← عرض مرسَل ← ورشة. 5 = الكلّ تمّ (سلّمنا ولّا أرشيف) */
export function fileBarIndex(stage: FileStage): number {
  switch (stage) {
    case 'demande':
      return 0
    case 'etude':
      return 1
    case 'devis':
      return 2
    case 'offre':
      return 3
    case 'contrat':
    case 'chantier':
      return 4
    default:
      return 5
  }
}

/** نفس الشريط في صفحة المطلب: بلا مشروع ← طلب جديد؛ عرض مبعوث ← عرض مرسَل؛ ديفي مصادق ← ديفي جاهز؛ وإلّا دراسة */
export function requestBarIndex(path: { project: unknown; estimate: { status: string } | null; offers: number }, projectActive: boolean): number {
  if (!path.project) return 0
  if (projectActive) return 4
  if (path.offers > 0) return 3
  if (path.estimate?.status === 'validated') return 2
  return 1
}

/** حالات الخطوات الخمسة من الرقم (5 = الكلّ تمّ) */
export function barStates(index: number, count = 5): StepState[] {
  return Array.from({ length: count }, (_, i) => (i < index ? 'done' : i === index ? 'now' : 'later'))
}

/** الزرّ الذهبي متاع الخطوة الجاية: «ولّد العرض وابعث للحريف» ولّا «حوّله لورشة» — الباقي بأساميه القديمة */
export const GOLD_NEXT = ['offer_send', 'site_start'] as const
export type GoldNext = (typeof GOLD_NEXT)[number]
export const isGoldNext = (v: NextAction | null): v is GoldNext => !!v && (GOLD_NEXT as readonly string[]).includes(v)

// ─────────────────────────────────────────── A4 · شريط المراحل

/** المرحلة الجارية (1..n) من project_phases وتقدّمها — n يجي من القاعدة (عشرين اليوم)، عمرو مكتوب باليد */
export function stageOf(phases: readonly { code: string }[], rows: readonly { phase_code: string; progress: number }[]): { at: number; total: number; done: boolean } {
  const total = phases.length
  const progress = (code: string) => Number(rows.find((r) => r.phase_code === code)?.progress ?? 0)
  const i = phases.findIndex((p) => progress(p.code) < 100)
  return i === -1 ? { at: total, total, done: total > 0 } : { at: i + 1, total, done: false }
}

/** «محضر التسليم» يتكتب كي توصل الورشة لآخر مرحلة (الاستلام)، ولّا المشروع «مكتمل» */
export function handoverOpen(stage: { at: number; total: number; done: boolean }, status: string): boolean {
  return status === 'done' || stage.done || (stage.total > 0 && stage.at === stage.total)
}

/** التحفّظات: سطر سطر، بلا الفارغ */
export const reserveLines = (text: string | null): string[] =>
  (text ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

// ─────────────────────────────────────────── A5 · العهدة قدّام خلاص السبت

/**
 * الناقص في العهدة باش يتخلّص السبت: المستحقّ ناقص العهدة (العهدة السالبة — صرف أكثر ممّا تسلّم — تتحسب صفر). بالملّيم،
 * وما يرجعش أقلّ من صفر. `float === null`: ما فمّاش عهدة نقارنو بيها (لا شاف ولا فريق) ← صفر، ما فمّاش تنبيه.
 */
export function payShortfall(due: number, float: number | null): number {
  if (float === null || due <= 0) return 0
  return Math.max(0, Math.round(due * 1000) - Math.round(Math.max(0, float) * 1000)) / 1000
}

// ─────────────────────────────────────────── A6 · مراقبة الجودة

export type QualityCheck = { key: 'titles' | 'photos' | 'summary' | 'cover' | 'three' | 'phases' | 'video'; required: boolean; ok: boolean }

/**
 * قبل ما تتنشر القصّة في «قصص النجاح»: اللازم هو نفسو شرط النشر (storyReady: العنوان باللغتين وتصويرة على الأقلّ)،
 * والمستحسن يحسّنها (التقديم، الغلاف، 3 تصاور، مرحلتين، فيديو) — ما يمنعش النشر.
 */
export function storyQuality(
  story: { title_ar: string; title_fr: string; summary_ar: string | null; summary_fr: string | null; cover_media_id: string | null } | null,
  chosen: readonly { kind: string; phase_code: string | null }[]
): QualityCheck[] {
  const photos = chosen.filter((m) => m.kind === 'photo')
  const phases = new Set(photos.map((m) => m.phase_code ?? ''))
  const filled = (s: string | null | undefined, min: number) => (s ?? '').trim().length >= min
  return [
    { key: 'titles', required: true, ok: !!story && filled(story.title_ar, 2) && filled(story.title_fr, 2) },
    { key: 'photos', required: true, ok: photos.length >= 1 },
    { key: 'summary', required: false, ok: !!story && filled(story.summary_ar, 20) && filled(story.summary_fr, 20) },
    { key: 'cover', required: false, ok: !!story?.cover_media_id },
    { key: 'three', required: false, ok: photos.length >= 3 },
    { key: 'phases', required: false, ok: phases.size >= 2 },
    { key: 'video', required: false, ok: chosen.some((m) => m.kind !== 'photo') },
  ]
}

/** الخطوات الثلاثة: التصاور ← المعطيات ← النشر */
export function storySteps(q: readonly QualityCheck[], published: boolean, hasMedia: boolean): Record<'media' | 'info' | 'publish', StepState> {
  const media = hasMedia && q.find((c) => c.key === 'photos')!.ok
  const info = q.find((c) => c.key === 'titles')!.ok
  if (published) return { media: 'done', info: 'done', publish: 'done' }
  if (!media) return { media: 'now', info: info ? 'done' : 'later', publish: 'later' }
  if (!info) return { media: 'done', info: 'now', publish: 'later' }
  return { media: 'done', info: 'done', publish: 'now' }
}

// ─────────────────────────────────────────── A7 · مصفوفة الصلاحيات

export type CellState = 'full' | 'partial' | 'none'

/** خانة في المصفوفة: الدور عندو عمليات الخدمة الكلّ، بعضها، ولّا حتّى وحدة */
export function cellOf(held: ReadonlySet<string>, codes: readonly string[]): CellState {
  const n = codes.filter((c) => held.has(c)).length
  return n === 0 ? 'none' : n === codes.length ? 'full' : 'partial'
}

/** الأدوار الأوّلين في المصفوفة كيما الاقتراح (مدير · كوميرسيال · شاف · مصوّر)، والباقي بعدهم بترتيبهم */
export const MATRIX_FIRST = ['super_admin', 'admin', 'agent_commercial', 'chef_chantier', 'photographe'] as const
export function matrixOrder<R extends { code: string }>(roles: readonly R[]): R[] {
  const first = MATRIX_FIRST.map((c) => roles.find((r) => r.code === c)).filter((r): r is R => !!r)
  return [...first, ...roles.filter((r) => !(MATRIX_FIRST as readonly string[]).includes(r.code))]
}
