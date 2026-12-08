import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { resumeFor } from '@/lib/ds/resume-state'
import { toLocale } from '@/lib/i18n'
import { NOINDEX } from '@/lib/seo'

/** تحويل برك، ما فيه ما يتفهرس */
export const metadata = NOINDEX

type Query = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined): string => (typeof v === 'string' ? v : Array.isArray(v) ? (v[0] ?? '') : '')

/**
 * /commencer/maison ما عادش صفحة (صاحب المشروع 08/12/2026: «remove this bulshit … since we dont need it»): الحاسبة بثلاثة
 * أسئلة تنحّات، والدار تتحسب في المحاكي الكامل وحدو (/simulateur?kind=construction).
 * الرابط يقعد يخدم باش حتّى رابط قديم ما يطيح:
 *  - بلا أجوبة: اللي عندو مشروع بداه يكمّل من وين وقف («ابدأ مشروعك» في الرأس)، و?nouveau=1 = بداية جديدة ديما؛
 *  - بأجوبة (روابط التقدير والنماذج القديمة: type، area، floors، h_…، و«بدّل» edit=1): نفس الأجوبة تمشي للمحاكي.
 */
export default async function HouseStartRedirect({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Query> }) {
  const [{ locale: raw }, sp] = await Promise.all([params, searchParams])
  const locale = toLocale(raw)

  const answers = new URLSearchParams({ kind: 'construction' })
  for (const [k, v] of Object.entries(sp)) {
    const value = one(v)
    if (k !== 'nouveau' && k !== 'kind' && value !== '') answers.set(k, value)
  }

  if (answers.size === 1 && one(sp.nouveau) !== '1') {
    const target = await resumeFor(locale, await getSession())
    if (target) redirect(target)
  }
  redirect(`/${locale}/simulateur?${answers.toString()}`)
}
