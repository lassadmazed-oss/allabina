import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { ep } from '@/lib/i18n/esp-partenaire'
import { addMonthsIso, proposedStart, replacedOf, replacedReason, upgradesNow } from '@/lib/partners'

/**
 * A paid upgrade applies at once (manager 09/12/2026, the owner's live case: FAC-2026-00010 Essentiel and FAC-2026-00019
 * Premium both paid, the space still said «3 sur 25 articles» and «Passer au pack supérieur»). The cause: the admin's
 * approve form proposed the running pack's end as the new start, so Premium waited behind Essentiel; paying an invoice
 * never moves a subscription. Now a dearer pack starts today and the running one stops that day; a waiting pack can be
 * started today from the partner file; the space shows the running pack's limits and the pack that follows.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const ACTIONS = read('lib/actions/partners.ts')

const essentiel = { code: 'essentiel', monthly_price: 59, price_on_request: false, is_free: false }
const pro = { code: 'pro', monthly_price: 119, price_on_request: false, is_free: false }
const premium = { code: 'premium', monthly_price: 199, price_on_request: false, is_free: false }

describe('pack upgrade at once: the rules', () => {
  it('a dearer pack upgrades now; the same or a cheaper one waits; nothing running = now', () => {
    expect(upgradesNow(premium, essentiel)).toBe(true)
    expect(upgradesNow(pro, essentiel)).toBe(true)
    expect(upgradesNow(essentiel, essentiel)).toBe(false)
    expect(upgradesNow(essentiel, premium)).toBe(false)
    expect(upgradesNow(premium, null)).toBe(false)
    expect(upgradesNow({ ...premium, price_on_request: true }, essentiel)).toBe(true)
    expect(upgradesNow(premium, { ...essentiel, is_free: true })).toBe(true)
  })

  it('the proposed start: today for an upgrade, else the running end (never in the past)', () => {
    expect(proposedStart('2026-12-09', '2027-01-09', true)).toBe('2026-12-09')
    expect(proposedStart('2026-12-09', '2027-01-09', false)).toBe('2027-01-09')
    expect(proposedStart('2026-12-09', null, false)).toBe('2026-12-09')
    expect(proposedStart('2026-12-09', '2026-12-01', false)).toBe('2026-12-09')
  })

  it('months are added as the database adds them (the day, or the month’s last)', () => {
    expect(addMonthsIso('2026-12-09', 1)).toBe('2027-01-09')
    expect(addMonthsIso('2026-12-09', 12)).toBe('2027-12-09')
    expect(addMonthsIso('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonthsIso('2028-01-31', 1)).toBe('2028-02-29')
    expect(addMonthsIso('2026-10-31', 36)).toBe('2029-10-31')
  })

  it('the replaced pack keeps a reason the admin list reads back', () => {
    expect(replacedReason('premium', '2026-12-09')).toBe('upgrade → premium · 2026-12-09')
    expect(replacedOf(replacedReason('premium', '2026-12-09'))).toEqual({ pack: 'premium', date: '2026-12-09' })
    expect(replacedOf('le client a changé d’avis')).toBeNull()
    expect(replacedOf(null)).toBeNull()
  })
})

describe('pack upgrade at once: the server', () => {
  it('another pack over the running one makes room first, and puts it back if the new one fails', () => {
    const subscribe = ACTIONS.slice(ACTIONS.indexOf('async function subscribe('), ACTIONS.indexOf('export async function subscribePartnerAction('))
    expect(subscribe).toContain('const room = await makeRoom(supplierId, pack, start, actorId)')
    expect(subscribe.indexOf('makeRoom(')).toBeLessThan(subscribe.indexOf("rpc('subscribe_partner'"))
    expect(subscribe).toContain('await room.undo()')
    const room = ACTIONS.slice(ACTIONS.indexOf('async function makeRoom('), ACTIONS.indexOf('async function subscribe('))
    // the same pack waits (a renewal); a start after the running end changes nothing
    expect(room).toContain('running.pack_code === pack || start >= running.ends_on')
    // today: stopped with its reason (its paid invoice keeps the period it billed); later: cut to the new start
    expect(room).toContain("status: 'cancelled'")
    expect(room).toContain('cancel_reason: replacedReason(pack, start)')
    expect(room).toContain('update({ ends_on: start })')
    // invoices are not touched: a credit for the unused days is the owner's call
    expect(room).not.toContain('pack_invoices')
  })

  it('«Démarrer aujourd’hui»: a waiting pack starts today for its length; not a renewal of the running pack', () => {
    const start = ACTIONS.slice(ACTIONS.indexOf('export async function startSubscriptionNowAction('), ACTIONS.indexOf('export async function markPackInvoicePaidAction('))
    expect(start).toContain("requireStaff(locale, 'suppliers.subscribe')")
    // the welcome months stay his (owner 10/12/2026)
    expect(start).toContain('const ends = addMonthsIso(today, Number(sub.months) + Number(sub.free_months ?? 0))')
    expect(start).toContain("running?.pack_code === sub.pack_code")
    expect(start).toContain('makeRoom(sub.supplier_id, sub.pack_code, today, actor.userId)')
    expect(start).toContain(".update({ starts_on: today, ends_on: ends })")
    expect(start).toContain("audit(actor, 'pack.start_now'")
  })
})

describe('pack upgrade at once: the admin forms', () => {
  it('the approve form proposes a start per pack and says which pack stops', () => {
    const form = read('components/ApproveRequestForm.tsx')
    expect(form).toContain('const startOf = (c: string) => defaults.startFor?.[c] ?? defaults.start')
    expect(form).toContain('setStart(startOf(e.target.value))')
    expect(form).toContain('value={start} onChange={(e) => setStart(e.target.value)}')
    expect(form).toContain('id="approve-replaces"')
    for (const file of ['components/admin/areas/partners/ApproveSheet.tsx', 'app/[locale]/admin/abonnements/page.tsx']) {
      const src = read(file)
      expect(src, file).toContain('proposedStart(today, ')
      expect(src, file).toContain('upgradesNow(x, runningPack)')
      expect(src, file).toContain('replaces: p.replacesHint')
      expect(src, file).not.toContain('running.ends_on > today ? running.ends_on : today')
      expect(src, file).not.toContain('r.date && r.date > today ? r.date : today')
    }
  })

  it('the partner file: the upgrade start, the replaced line, «Démarrer aujourd’hui»', () => {
    const card = read('components/PartnerPackCard.tsx')
    // 09/12 (money walk): a renewal waits for the last pack still to run, a queued one included
    // 19/12/2026 (Saif, «2029»): each pack its own start, and the form follows the pack picked
    expect(card).toContain('const startFor = proposedStarts(today, coveredUntil, active, runningPack)')
    expect(card).toContain('<PackSubscribeForm')
    const form = read('components/admin/areas/partners/PackSubscribeForm.tsx')
    expect(form).toContain('setStart(startOf(e.target.value))')
    expect(form).toContain('value={start} onChange={(e) => setStart(e.target.value)}')
    expect(form).toContain("w.replaces.replace('{old}', nameOf(plan.replaces))")
    expect(card).toContain('action={startSubscriptionNowAction}')
    expect(card).toContain("s.starts_on > today && running?.pack_code !== s.pack_code")
    expect(card).toContain('replacedOf(reason)')
  })

  it('the words, in both languages', () => {
    for (const d of [ar, fr]) {
      expect(d.partners.startNow.length).toBeGreaterThan(3)
      expect(d.partners.replacedBy).toContain('{pack}')
      expect(d.partners.replacedBy).toContain('{date}')
      expect(d.partners.replacesHint).toContain('{old}')
      expect(d.partners.replacesHint).toContain('{date}')
      expect(d.msg.pack_started.length).toBeGreaterThan(10)
    }
    expect(fr.partners.startNow).toBe('Démarrer aujourd’hui')
    // the owner (09/12/2026): no credit for the days left of the replaced pack; every admin form that replaces one says so
    expect(ar.partners.replacesHint).toContain('ما فمّاش تعويض على الأيّام اللي بقات.')
    expect(fr.partners.replacesHint).toContain('Les jours restants ne sont pas remboursés.')
  })
})

describe('pack upgrade at once: the space follows the running pack', () => {
  const page = read('app/[locale]/fournisseur/(portal)/abonnement/page.tsx')

  it('unlimited items read ∞; the waiting pack says when it starts', () => {
    expect(page).toContain("fill(e.usedItems, { x: formatNumber(st.items), y: '∞' })")
    expect(page).toContain('id="pack-next"')
    expect(page).toContain('fill(e.next, { pack: packName(next.pack_code), date: formatDate(next.starts_on) })')
    expect(ep('fr').pack.next).toBe('{pack} à partir du {date}')
    expect(ep('ar').pack.next).toContain('{pack}')
  })

  it('«upgrade» only below the top pack, a waiting dearer pack included; the arrow follows the language', () => {
    expect(page).toContain('const highest = nextRow && runningRow')
    expect(page).toContain('x.monthly_price > highest.monthly_price')
    expect(page).toContain("<span aria-hidden=\"true\">{locale === 'ar' ? '←' : '→'}</span>")
  })

  it('the pack choice marks the running pack and the waiting one', () => {
    const packs = read('app/[locale]/fournisseur/(portal)/abonnement/packs/page.tsx')
    expect(packs).toContain('id="pack-current"')
    expect(packs).toContain('next?.pack_code === pack.code')
    expect(packs).toContain('fill(e.next, { pack: nameOf(locale, pack), date: formatDate(next.starts_on) })')
  })

  it('«days left» counts to the last day paid for, a waiting pack included', () => {
    const state = read('app/[locale]/fournisseur/_lib/state.ts')
    expect(state).toContain(".from('partner_subscriptions').select('ends_on')")
    expect(state).toContain('const daysLeft = pack?.ends_on && coveredUntil ? daysBetween(today(), coveredUntil) : null')
  })
})
