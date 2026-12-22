'use server'

import { randomBytes } from 'node:crypto'
import { defaultPlan, houseById, houseCost, payOf, planOf, rateOf } from '@/components/maison-eco/ui/data'
import { getSession } from '@/lib/auth'
import { normalizePhone } from '@/lib/citizens'
import { CONSULT_PER_HOUR } from '@/lib/consultation'
import { cashTtc, faciliteFromParam, facilitePlan, faciliteSnapshot, faciliteToParam } from '@/lib/facilite'
import { str } from '@/lib/form'
import { takeFormSlot } from '@/lib/form-limits'
import { toLocale } from '@/lib/i18n'
import { FACILITE_TEXTS } from '@/lib/i18n/facilite'
import { ecoPricing } from '@/lib/maison-eco/live-pricing'
import { asShell, poolFromParam, poolShellCost, poolToParam } from '@/lib/pool/estimate'
import { sb } from '@/lib/supabase'
import { humanCheck } from '@/lib/turnstile'
import { maisonPicks, type MaisonPicks } from '@/lib/maison-eco/picks'

export type MaisonEcoAnswer = { ok: true; ref: string } | { ok: false; error: 'name' | 'phone' | 'house' | 'human' | 'busy' | 'generic' }

const REF_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** ME-YYMM-XXXX, made on the server (the visitor's browser no longer invents it) */
function newRef(now = new Date()): string {
  const yymm = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}`
  return `ME-${yymm}-${[...randomBytes(4)].map((b) => REF_ABC[b % REF_ABC.length]).join('')}`
}

/**
 * «ابعث الطلب» of «المنزل الاقتصادي السريع» (Saif 15/12/2026, before the page goes on the landing page): the request
 * becomes a row of «طلبات الاستشارة» (source maison_eco); the database rings the team and e-mails the team address
 * (migration 20270505090000). The house is read again here from the list (house, size, plan, pool), never the
 * browser's amounts. Same guards as «احجز استشارة»: hidden field for robots, a limit per number per hour (answers
 * «sent» with the last reference, nothing written), Turnstile, and the device/day limit. Nothing is sent to the visitor.
 */
export async function sendMaisonEcoAction(form: FormData): Promise<MaisonEcoAnswer> {
  const locale = toLocale(form.get('locale'))
  const name = str(form, 'full_name')
  const phone = normalizePhone(str(form, 'phone'))
  if (name.length < 2) return { ok: false, error: 'name' }
  if (!phone) return { ok: false, error: 'phone' }

  const size = Number(str(form, 'size')) || 0
  const design = houseById(str(form, 'd'))
  if (!design || (size && design.size !== size)) return { ok: false, error: 'house' }
  const plan = planOf(str(form, 'plan')) ?? defaultPlan()
  // the fast house's pool is its concrete structure only (Saif 16/12): an old link's finish/options are dropped
  const asked = poolFromParam(str(form, 'pool'))
  const pool = asked ? asShell(asked) : null

  // a robot filled the hidden field: it is told «sent», nothing is written
  if (str(form, 'company_url') !== '') return { ok: true, ref: newRef() }

  const since = new Date(Date.now() - 3600_000).toISOString()
  const { data: recent } = await sb().from('consultation_requests').select('ref').eq('phone', phone).gte('created_at', since).order('created_at', { ascending: false }).limit(CONSULT_PER_HOUR)
  if ((recent ?? []).length >= CONSULT_PER_HOUR) {
    const last = (recent ?? []).find((r) => typeof r.ref === 'string' && r.ref)?.ref as string | undefined
    return { ok: true, ref: last ?? newRef() }
  }
  if (!(await humanCheck(form))) return { ok: false, error: 'human' }
  const slot = await takeFormSlot('maison_eco')
  if (slot !== 'ok') return { ok: false, error: 'busy' }

  // the prices per m² and the instalment settings as the admin set them now (22/12/2026), never the browser's
  const { rates, vat, facilite } = await ecoPricing()
  const pay = payOf(design, pool, plan, rates)
  const choice = faciliteFromParam(str(form, 'fac'), facilite)
  const facPlan = choice ? facilitePlan(Math.round(cashTtc(pay.total, 'ht', vat)), choice, facilite.yearlyRate) : null
  // what he chose in the catalogue for this house (16/12/2026), priced on its m²: goes with the request
  const picks = await maisonPicks(design.size)
  const link = new URLSearchParams({ size: String(design.size), d: design.id, plan: plan.id })
  if (pool) link.set('pool', poolToParam(pool))
  else if (design.pool) link.set('pool', '0')
  if (facPlan) link.set('fac', faciliteToParam(facPlan))
  const house = {
    design: design.id,
    design_ar: design.name.ar,
    design_fr: design.name.fr,
    size: design.size,
    // Saif 17/12/2026, the models by plot size: its kind, its plot, its delivery and its annex (Kerkennah's pool house)
    type: design.type,
    plot: `${design.plot.w}x${design.plot.h}`,
    days: design.days,
    price_m2: rateOf(design, rates),
    house_amount: houseCost(design, rates),
    annex: design.annex ? { ar: design.annex.name.ar, fr: design.annex.name.fr, m2: design.annex.m2 } : null,
    plan: facPlan ? 'facilite' : plan.id,
    // the team's page and e-mail read these words: both prices are in `facilite` below
    plan_ar: facPlan ? FACILITE_TEXTS.ar.summary(facPlan) : plan.name.ar,
    plan_fr: facPlan ? FACILITE_TEXTS.fr.summary(facPlan) : plan.name.fr,
    facilite: facPlan ? faciliteSnapshot(facPlan, vat) : null,
    pool: pool ? poolToParam(pool) : null,
    pool_kind: pool ? 'shell' : null,
    pool_amount: pool ? poolShellCost(pool) : null,
    total: pay.total,
    upfront: pay.upfront,
    discount: pay.discount,
    query: link.toString(),
    ...(picks.lines.length
      ? {
          choices: picks.lines.map((l) => ({ ref: l.ref, name: l.name.slice(0, 120), company: l.company.slice(0, 120), qty: l.quantity, mode: l.mode, amount: l.amount })),
          choices_total: picks.total,
        }
      : {}),
  }

  const session = await getSession()
  for (let attempt = 0; attempt < 3; attempt++) {
    const ref = newRef()
    const { error } = await sb()
      .from('consultation_requests')
      .insert({ source: 'maison_eco', full_name: name.slice(0, 120), phone, house, ref, citizen_id: session?.citizenId ?? null, locale })
    if (!error) return { ok: true, ref }
    // the same reference twice (1 in a million): a new one
    if (error.code !== '23505') break
  }
  return { ok: false, error: 'generic' }
}

/**
 * His catalogue picks for a fast house, priced on its m² (Saif 16/12/2026: «ياخذ لافير هذايا ومعاه شنو اختار لدارو»):
 * the popup shows them above the request. Read only from his own browser's basket; an unknown house → nothing.
 */
export async function maisonPicksAction(designId: string): Promise<MaisonPicks> {
  const design = houseById(String(designId ?? ''))
  if (!design) return { lines: [], total: 0 }
  return maisonPicks(design.size)
}
