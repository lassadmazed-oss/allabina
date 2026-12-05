'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { requireStaff } from '@/lib/auth'
import { parseDecimal } from '@/lib/format'
import { str, withFlash } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import {
  LBINA_AREA_MAX,
  LBINA_AREA_MIN,
  LBINA_CATS,
  LBINA_DEFAULTS,
  LBINA_MATERIALS_MAX,
  LBINA_PHASES,
  LBINA_RATE_MAX,
  LBINA_RATE_MIN,
  LBINA_STAGES,
  LBINA_TAX,
  LBINA_WHO,
  normalizeLbina,
  pctSum,
  type LbinaParams,
  type LbinaPhaseCode,
  type LbinaTax,
} from '@/lib/lbina'
import { getLbinaFresh } from '@/lib/lbina-data'
import { revalidatePublic } from '@/lib/revalidate'
import { sb } from '@/lib/supabase'

/**
 * برنامج «لبنة بلبنة» في الإدارة (05/12/2026). صاحب المشروع: «تربطها بالإدارة». كلّ ما يشوفو الزائر يتبدّل هنا: المساحات
 * وسوم المتر، حدود الفلوس والادخار، نصيب كلّ مرحلة ومدّتها ومحطّات التوقّف، نصوصها، وشكون يدخل فيها. القديم يتكتب في
 * السجلّ قبل كلّ تبديل — حتّى «رجّع أرقام الملفّ» ما يمحي شيء بلا أثر.
 */

const SECTIONS = ['base', 'stages', 'stage'] as const
type Section = (typeof SECTIONS)[number]

const pageOf = (locale: string) => `/${locale}/admin/lbina`

/** الصفحات العمومية اللي تقرا البرنامج */
function refresh(locale: string) {
  revalidatePublic(pageOf(locale))
  for (const l of ['ar', 'fr']) revalidatePublic(`/${l}/brique-par-brique`)
}

/** الرسالة = مفتاح الغلطة في t.err */
class Invalid extends Error {}

/** رقم من الاستمارة: فارغ ولّا برّا الحدود ولّا موش رقم = غلطة (ما نقصّوش بالسكات) */
function numberOf(form: FormData, key: string, min: number, max: number): number {
  const n = parseDecimal(str(form, key))
  if (n === null || n < min || n > max) throw new Invalid('lbina_number')
  return n
}
function intOf(form: FormData, key: string, min: number, max: number): number {
  const n = numberOf(form, key, min, max)
  if (!Number.isInteger(n)) throw new Invalid('lbina_number')
  return n
}
const lines = (form: FormData, key: string): string[] =>
  str(form, key)
    .split(/\r?\n/)
    .map((line) => line.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, LBINA_MATERIALS_MAX)

function apply(section: Section, form: FormData, p: LbinaParams): LbinaParams {
  switch (section) {
    case 'base': {
      const areas = p.areas.map((a, i) => ({
        m2: intOf(form, `area.${i}.m2`, LBINA_AREA_MIN, LBINA_AREA_MAX),
        label_ar: str(form, `area.${i}.label_ar`).slice(0, 60) || a.label_ar,
        label_fr: str(form, `area.${i}.label_fr`).slice(0, 60) || a.label_fr,
      }))
      if (new Set(areas.map((a) => a.m2)).size !== areas.length) throw new Invalid('lbina_areas')
      const standings = p.standings.map((s) => ({
        ...s,
        rate: intOf(form, `standing.${s.code}.rate`, LBINA_RATE_MIN, LBINA_RATE_MAX),
        label_ar: str(form, `standing.${s.code}.label_ar`).slice(0, 80) || s.label_ar,
        label_fr: str(form, `standing.${s.code}.label_fr`).slice(0, 80) || s.label_fr,
      }))
      // «عندي … برك»: خانة فارغة = الزرّ يتنحّى
      const quick = p.cash.quick.flatMap((q, i) => {
        if (!str(form, `quick.${i}.amount`)) return []
        return [
          {
            amount: intOf(form, `quick.${i}.amount`, 1, 10_000_000),
            label_ar: str(form, `quick.${i}.label_ar`).slice(0, 40) || q.label_ar,
            label_fr: str(form, `quick.${i}.label_fr`).slice(0, 40) || q.label_fr,
          },
        ]
      })
      const cash = { min: intOf(form, 'cash.min', 0, 1_000_000), step: intOf(form, 'cash.step', 1, 100_000), start: intOf(form, 'cash.start', 0, 10_000_000), quick }
      const monthly = {
        min: intOf(form, 'monthly.min', 1, 1_000_000),
        max: intOf(form, 'monthly.max', 1, 1_000_000),
        step: intOf(form, 'monthly.step', 1, 100_000),
        start: intOf(form, 'monthly.start', 1, 1_000_000),
      }
      if (cash.start < cash.min || monthly.min > monthly.max || monthly.start < monthly.min || monthly.start > monthly.max) throw new Invalid('lbina_bounds')
      const packs = [0, 1, 2].map((i) => intOf(form, `pack.${i}`, 1, LBINA_STAGES))
      if (!(packs[0] < packs[1] && packs[1] < packs[2])) throw new Invalid('lbina_packs')
      // الأسوام بالأداء ولّا بلاه: خانة ناقصة تخلّي اللي مسجّل
      const tax = str(form, 'tax')
      const wanted = intOf(form, 'defaultArea', LBINA_AREA_MIN, LBINA_AREA_MAX)
      if (!areas.some((a) => a.m2 === wanted)) throw new Invalid('lbina_areas')
      return {
        ...p,
        areas,
        defaultArea: wanted,
        standings,
        cash,
        monthly,
        lockStage: intOf(form, 'lockStage', 1, LBINA_STAGES),
        tax: (LBINA_TAX as readonly string[]).includes(tax) ? (tax as LbinaTax) : p.tax,
        packs,
        phases: p.phases.map((ph) => ({
          ...ph,
          label_ar: str(form, `phase.${ph.code}.label_ar`).slice(0, 80) || ph.label_ar,
          label_fr: str(form, `phase.${ph.code}.label_fr`).slice(0, 80) || ph.label_fr,
        })),
      }
    }
    case 'stages': {
      const stages = p.stages.map((s) => {
        const phase = str(form, `stage.${s.id}.phase`)
        return {
          ...s,
          pct: numberOf(form, `stage.${s.id}.pct`, 0, 100),
          days: intOf(form, `stage.${s.id}.days`, 1, 365),
          checkpoint: str(form, `stage.${s.id}.checkpoint`) === 'on',
          phase: (LBINA_PHASES as readonly string[]).includes(phase) ? (phase as LbinaPhaseCode) : s.phase,
        }
      })
      // الأنصبة لازم تجمع 100 بالضبط: بلاها مجموع المراحل ما يساويش كلفة الدار
      if (pctSum(stages.map((s) => s.pct)) !== 100) throw new Invalid('lbina_pct')
      return { ...p, stages }
    }
    case 'stage': {
      const id = Number(str(form, 'stage'))
      if (!p.stages.some((s) => s.id === id)) throw new Invalid('generic')
      const text = (key: string, max: number, fallback: string) => str(form, key).slice(0, max) || fallback
      return {
        ...p,
        stages: p.stages.map((s) =>
          s.id !== id
            ? s
            : {
                ...s,
                title_ar: text('title_ar', 160, s.title_ar),
                title_fr: text('title_fr', 160, s.title_fr),
                desc_ar: text('desc_ar', 800, s.desc_ar),
                desc_fr: text('desc_fr', 800, s.desc_fr),
                materials_ar: lines(form, 'materials_ar'),
                materials_fr: lines(form, 'materials_fr'),
                motivation_ar: text('motivation_ar', 500, s.motivation_ar),
                motivation_fr: text('motivation_fr', 500, s.motivation_fr),
                who: LBINA_WHO.filter((w) => str(form, `who.${w}`) === 'on'),
                cats: LBINA_CATS.filter((c) => str(form, `cat.${c}`) === 'on'),
              },
        ),
      }
    }
  }
}

async function write(actorId: string, patch: { params?: LbinaParams; enabled?: boolean }, current: { enabled: boolean; params: LbinaParams }) {
  const row = { id: true, enabled: patch.enabled ?? current.enabled, params: patch.params ?? current.params, updated_by: actorId, updated_at: new Date().toISOString() }
  return sb().from('lbina_settings').upsert(row, { onConflict: 'id' })
}

export async function saveLbinaAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.simulator')
  const section = str(form, 'section') as Section
  const page = pageOf(locale)
  if (!SECTIONS.includes(section)) redirect(withFlash(page, 'err', 'generic'))
  const back = section === 'stage' ? `${page}#l-stage-${str(form, 'stage').replace(/\D/g, '')}` : `${page}#l-${section}`

  const current = await getLbinaFresh()
  // القاعدة ما جاوبتش: ما نكتبوش أرقام الملفّ فوق إعدادو
  if (current.failed) redirect(withFlash(back, 'err', 'generic'))
  let next: LbinaParams
  try {
    next = normalizeLbina(apply(section, form, current.params))
  } catch (e) {
    if (e instanceof Invalid) redirect(withFlash(back, 'err', e.message))
    throw e
  }
  const { error } = await write(actor.userId, { params: next }, current)
  if (error) redirect(withFlash(back, 'err', 'generic'))
  await audit(actor, 'lbina.save', 'lbina', null, { before: current.params, after: next, note: section === 'stage' ? `stage ${str(form, 'stage')}` : section })
  refresh(locale)
  redirect(withFlash(back, 'ok', 'saved'))
}

export async function toggleLbinaAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.publish')
  const enabled = str(form, 'enabled') === '1'
  const current = await getLbinaFresh()
  if (current.failed) redirect(withFlash(pageOf(locale), 'err', 'generic'))
  const { error } = await write(actor.userId, { enabled }, current)
  if (error) redirect(withFlash(pageOf(locale), 'err', 'generic'))
  await audit(actor, 'lbina.toggle', 'lbina', null, { before: current.enabled, after: enabled })
  refresh(locale)
  redirect(withFlash(pageOf(locale), 'ok', enabled ? 'lbina_on' : 'lbina_off'))
}

export async function resetLbinaAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const actor = await requireStaff(locale, 'rates.simulator')
  const page = `${pageOf(locale)}#l-reset`
  if (str(form, 'confirm') !== 'on') redirect(withFlash(page, 'err', 'purge_confirm'))
  const current = await getLbinaFresh()
  // السجلّ لازم يحفظ القديم الصحيح: بلاه ما نرجّعوش للأصل
  if (current.failed) redirect(withFlash(page, 'err', 'generic'))
  const { error } = await write(actor.userId, { params: LBINA_DEFAULTS }, current)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  // القديم كامل في السجلّ: يتعاود يتكتب منّو كان لزم
  await audit(actor, 'lbina.reset', 'lbina', null, { before: current.params })
  refresh(locale)
  redirect(withFlash(pageOf(locale), 'ok', 'lbina_reset'))
}
