import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { welcomeHeir, type WelcomeSub } from '@/lib/partners'

/**
 * «ألغي الفاتورة» حتّى المخلّصة (Saif 11/12/2026: «خلصت 12 شهر وهو حب يخلص الشهر … نحب نفسخ الفاكتور»، ثمّ «ابنيها،
 * الهديّة تمشي مع الشهر، وبلا خبر للشركة»).
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20270423090000_facture_annulee.sql')
const ACTIONS = read('lib/actions/partners.ts')
const action = ACTIONS.slice(ACTIONS.indexOf('export async function cancelPackInvoiceAction'), ACTIONS.indexOf('/**\n * المتابعة'))

describe('the table', () => {
  it('a cancelled invoice may keep its paid date; issued has none, paid has one', () => {
    expect(SQL).toContain("pg_get_constraintdef(oid) like '%(status = ''paid''::text) = (paid_on IS NOT NULL)%'")
    expect(SQL).toContain("alter table pack_invoices add constraint pack_invoices_paid_on_check check (")
    expect(SQL).toContain("(status = 'paid' and paid_on is not null)")
    expect(SQL).toContain("or (status = 'issued' and paid_on is null)")
    expect(SQL).toContain("or status = 'cancelled'")
  })

  it('no delete, no new figures, no new trigger: the company hears only of «paid»', () => {
    expect(SQL).not.toMatch(/create (or replace )?(function|trigger)/i)
    expect(SQL).not.toMatch(/notify_partner|notifications/)
  })
})

describe('the action', () => {
  it('cancels an issued or a paid invoice, never a cancelled one, with a reason, never on his own company', () => {
    expect(action).toContain("if (invoice.status !== 'issued' && invoice.status !== 'paid') redirect(withFlash(page, 'err', 'invoice_closed'))")
    expect(action).toContain(".in('status', ['issued', 'paid'])")
    expect(action).toContain("if (reason.length < 3) redirect(withFlash(page, 'err', 'reason_required'))")
    expect(action).toContain('if (ownCompany(actor, invoice.supplier_id as string))')
    expect(action).toContain("requireStaff(locale, 'suppliers.invoices')")
  })

  it('its pack stops with it, and the welcome months go to the pack that stays', () => {
    expect(action).toContain(".update({ status: 'cancelled', cancelled_at: now, cancelled_by: actor.userId, cancel_reason: why })")
    expect(action).toContain("heir = welcomeHeir(Number(stopped.free_months), remaining)")
  })

  it('no message to the company: no SMS, no e-mail, no notice', () => {
    // البريم، القطعة 3ب: الإشعار الوحيد يمشي للموظّف اللي خذا بريم على الفاتورة («تصحيح في بريمك»)، موش للشركة
    const toEmployee = "if (invoice.status === 'paid') await notifyPrimeCancellation('pack_invoice', id)"
    expect(action).toContain(toEmployee)
    expect(action.replace(toEmployee, '')).not.toMatch(/notify|email|sms|after\(/i)
  })
})

describe('the welcome months follow the month (welcomeHeir)', () => {
  const sub = (over: Partial<WelcomeSub>): WelcomeSub => ({ id: 'm', starts_on: '2028-04-11', months: 1, free_months: 0, pack_welcome: 4, ...over })

  it('LCDM: 12 months + 4 cancelled → the waiting month carries the 4, its end moves', () => {
    expect(welcomeHeir(4, [sub({})])).toEqual({ id: 'm', free_months: 4, ends_on: '2028-09-11' })
  })

  it('nothing to move: no welcome on the cancelled one, nothing left, or one left already has it', () => {
    expect(welcomeHeir(0, [sub({})])).toBeNull()
    expect(welcomeHeir(4, [])).toBeNull()
    expect(welcomeHeir(4, [sub({ free_months: 2 })])).toBeNull()
    expect(welcomeHeir(4, [sub({ pack_welcome: 0 })])).toBeNull()
  })

  it('the earliest one takes them, by its own pack, unless the longer end would run into the next one', () => {
    const a = sub({ id: 'a', starts_on: '2027-01-01', pack_welcome: 2 })
    const b = sub({ id: 'b', starts_on: '2027-06-01' })
    expect(welcomeHeir(4, [b, a])).toEqual({ id: 'a', free_months: 2, ends_on: '2027-04-01' })
    expect(welcomeHeir(4, [a, sub({ id: 'b', starts_on: '2027-03-01' })])).toBeNull()
  })
})

describe('the words', () => {
  it('Arabic and French say the pack stops and nothing goes to the company', () => {
    expect(ar.partners.cancelInvoiceHint).toContain('الشركة ما يوصلها حتّى خبر')
    expect(fr.partners.cancelInvoiceHint).toContain('aucun message')
    expect(ar.msg.invoice_cancelled).toBeTruthy()
    expect(fr.msg.invoice_cancelled).not.toMatch(/ [:?]/)
    expect(fr.partners.cancelPaidHint).not.toMatch(/ [:?]/)
  })
})
