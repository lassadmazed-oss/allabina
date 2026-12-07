import type { Locale } from '@/lib/i18n'
import type { StoryMedia } from '@/lib/site-queries'

/**
 * قصّة النجاح «نهار بنهار» كيما في التصميم (realisations.html وrealisation.html، 07/12/2026): الصور مرتّبة بنهار
 * التصوير، وكلّ نهار بعددو، اسمو (الإربعاء…)، وقدّاش بعد اللي قبلو. نفس الحساب للقائمة ولصفحة القصّة.
 */

export type StoryDay = { iso: string; dm: string; first: number; count: number }

const WD_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الإربعاء', 'الخميس', 'الجمعة', 'السبت']
const WD_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`)

/** «25/11» */
export const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
/** «25/11/2026» */
export const fullDate = (iso: string) => `${dayMonth(iso)}/${iso.slice(0, 4)}`

export const weekday = (iso: string, locale: Locale) => (locale === 'fr' ? WD_FR : WD_AR)[day(iso).getUTCDay()]

/** الصور (مرتّبة بنهار التصوير) ← الأيّام، كلّ نهار من وين يبدا وقدّاش فيه */
export function storyDays(photos: readonly Pick<StoryMedia, 'taken_on'>[]): StoryDay[] {
  const out: StoryDay[] = []
  photos.forEach((p, i) => {
    const iso = p.taken_on.slice(0, 10)
    const last = out[out.length - 1]
    if (last && last.iso === iso) last.count++
    else out.push({ iso, dm: dayMonth(iso), first: i, count: 1 })
  })
  return out
}

/** «5 صور»، «16 صورة» (كيما التصميم: صورة وحدة ولّا أكثر من عشرة = صورة) */
export const photosLabel = (n: number, locale: Locale) => (locale === 'fr' ? `${n} photo${n > 1 ? 's' : ''}` : `${n} ${n === 1 || n > 10 ? 'صورة' : 'صور'}`)

/** بين نهارين: «غدوة»، «بعد 3 أيّام» */
export function gapLabel(from: string, to: string, locale: Locale): string {
  const n = Math.round((day(to).getTime() - day(from).getTime()) / 86400000)
  if (locale === 'fr') return n <= 1 ? 'Le lendemain' : `${n} jours plus tard`
  if (n <= 1) return 'غدوة'
  if (n === 2) return 'بعد يومين'
  return n <= 10 ? `بعد ${n} أيّام` : `بعد ${n} يوم`
}

/**
 * شبكة نهار في صفحة القصّة (4 أعمدة، و3 في التليفون): الأولى كبيرة، والأخيرات يكمّلو السطر بكلاسات التصميم —
 * في الحاسوب «wide» (زوز خانات) ولّا «big» كي يقعد فراغ، وفي التليفون «p2»/«p3» على آخر خانة صغيرة. نفس اللي في
 * التصميم للأيّام اللي فيه (5، 9، 16، 4 صور)، والباقي بنفس المنطق.
 */
export function tileClasses(n: number): string[] {
  const out = Array.from({ length: n }, (_, k) => (k === 0 ? ['rz-ph', 'rz-ph--big'] : ['rz-ph']))
  if (n > 1) {
    const r4 = (n - 1) % 4
    if (r4 === 3) out[n - 1].push('rz-ph--wide')
    else if (r4 === 2) {
      out[n - 1].push('rz-ph--wide')
      out[n - 2].push('rz-ph--wide')
    } else if (r4 === 1) out[n - 1].push('rz-ph--big')
    const singles = out.map((c, k) => (k > 0 && !c.includes('rz-ph--big') ? k : -1)).filter((k) => k > 0)
    const last = singles[singles.length - 1]
    if (last !== undefined) {
      if (singles.length % 3 === 1) out[last].push('rz-ph--p3')
      else if (singles.length % 3 === 2) out[last].push('rz-ph--p2')
    }
  }
  return out.map((c) => c.join(' '))
}

/** الخانات العريضة تاخو صورة أعرض في التليفون */
export const tileSizes = (cls: string) => (/--big|--wide|--p3/.test(cls) ? '(max-width: 760px) 92vw, 560px' : '(max-width: 760px) 31vw, 280px')

/** أيقونة نوع البناء (3D): محلّ، سور، ولّا دار */
export function typeIcon(name: string | null | undefined): string {
  const s = (name ?? '').toLowerCase()
  if (/محل|محلّ|commerce|local|boutique|café|مقهى|تهيئة|aménagement/.test(s)) return 'shop'
  if (/سور|clôture|mur/.test(s)) return 'wall'
  if (/عمارة|immeuble|شقق|appartement/.test(s)) return 'factory'
  return 'house'
}
