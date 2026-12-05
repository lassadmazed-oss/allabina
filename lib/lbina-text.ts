import { formatNumber, isolateNumbers } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { LBINA_STAGES, stageNo, type LbinaParams, type LbinaPlan, type LbinaStage } from '@/lib/lbina'

/**
 * نصوص برنامج «لبنة بلبنة»: تعبئة {…} في القاموس، نصوص المراحل حسب اللغة، ورسائل واتساب وملخّص الطلب.
 * لا React ولا خادم: يخدم في المتصفّح، في الخادم وفي الاختبارات.
 */

type Vars = Record<string, string | number>

/** يعبّي {…} في نصّ القاموس */
export const fill = (template: string, vars: Vars = {}): string => template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in vars ? String(vars[key]) : whole))

/**
 * للعرض: أرقام النصّ نفسو تتعزل قبل («100%»، «المرحلة 1»)، وبعدها تتعبّى القيم — والقيم الرقمية تجي معزولة من
 * `formatNumber`. هكّا حتّى رقم ما ينقلب وسط الجملة العربية، وما يتعزلش مرّتين.
 */
export const tpl = (template: string, vars: Vars = {}): string => fill(isolateNumbers(template), vars)

/**
 * نصّ عادي (واتساب، خانة الوصف في الطلب): بلا علامات العزل. الفراغ الرفيع بين الآلاف (U+202F) يقعد: بيه «24 000» رقم
 * واحد في نصّ عربي؛ بفراغ عادي ينقلب «000 24».
 */
export const plain = (text: string): string => text.replace(/[⁦-⁩]/g, '')

export const labelOf = (item: { label_ar: string; label_fr: string }, locale: Locale): string => (locale === 'fr' && item.label_fr ? item.label_fr : item.label_ar)

/** نصوص المرحلة باللغة: الفرنسي الناقص ياخذ العربي */
export function stageText(stage: LbinaStage, locale: Locale): { title: string; desc: string; materials: string[]; motivation: string } {
  const fr = locale === 'fr'
  return {
    title: fr && stage.title_fr ? stage.title_fr : stage.title_ar,
    desc: fr && stage.desc_fr ? stage.desc_fr : stage.desc_ar,
    materials: fr && stage.materials_fr.length > 0 ? stage.materials_fr : stage.materials_ar,
    motivation: fr && stage.motivation_fr ? stage.motivation_fr : stage.motivation_ar,
  }
}

/** مدّة بالأشهر بكلمتها الصحيحة: «شهر واحد»، «شهرين»، «5 أشهر»، «86 شهر» — الرقم يجي معزول */
export function monthsText(t: Dict['lbina'], months: number): string {
  if (months === 1) return isolateNumbers(t.monthsOne)
  if (months === 2) return isolateNumbers(t.monthsTwo)
  return fill(months <= 10 ? t.monthsFew : t.monthsMany, { months: formatNumber(months) })
}

/** رسالة «ابدأ بأوّل لبنة» على واتساب — نصّ ملفّو */
export function lbinaWaText(t: Dict['lbina'], plan: LbinaPlan): string {
  return plain(fill(t.waHeader, { area: plan.area, cash: formatNumber(plan.cash), n: plan.unlocked }))
}

/** رسالة «استفسر عن المرحلة n» على واتساب — نصّ ملفّو */
export function lbinaStageWaText(t: Dict['lbina'], locale: Locale, plan: LbinaPlan, stage: LbinaStage): string {
  return plain(
    fill(t.waStage, {
      area: plan.area,
      cash: formatNumber(plan.cash),
      n: plan.unlocked,
      stage: stage.id,
      title: stageText(stage, locale).title,
      cost: formatNumber(plan.costs[stage.id - 1]),
    }),
  )
}

/** الملخّص اللي يتكتب في وصف الطلب (الإدارة تقراه في الدوسي): من أرقام محسوبة في الخادم، موش من نصّ جاي في الرابط */
export function lbinaRequestText(t: Dict['lbina'], locale: Locale, p: LbinaParams, plan: LbinaPlan): string {
  const standing = p.standings.find((s) => s.rate === plan.rate)
  return plain(
    fill(t.requestNote, {
      area: plan.area,
      standing: standing ? labelOf(standing, locale) : '',
      total: formatNumber(plan.total),
      tax: p.tax === 'ht' ? t.taxShortHt : t.taxShortTtc,
      cash: formatNumber(plan.cash),
      n: plan.unlocked,
      stages: LBINA_STAGES,
      monthly: formatNumber(plan.monthly),
    }),
  )
}

/** «المراحل: 01 · 02» — أرقام المراحل اللي يدخل فيها متدخّل */
export const stageList = (ids: readonly number[]): string => ids.map(stageNo).join(' · ')
