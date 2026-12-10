/**
 * «وصلنا خلاصك / Paiement reçu» (owner 10/12/2026): the SMS texts after a payment. Pure: no database, no network.
 *
 * Short on purpose: an Arabic SMS is unicode, 70 characters, then 67 a part; each text stays within two parts (137), the
 * French ones within one (plain letters, é è à ù only: no ç, no ’, which would turn the message to unicode). The amount
 * in DT, the reference, and the site's address, so the message is recognised and can be checked.
 */

export type NoticeLocale = 'ar' | 'fr'

/** «5 000», «1 699,32», «125 000,50»: plain spaces and a comma (a thin or no-break space would make a French SMS unicode) */
export function smsAmount(value: number): string {
  const millimes = Math.round(Math.abs(value) * 1000)
  const whole = Math.floor(millimes / 1000)
  const fraction = String(millimes % 1000).padStart(3, '0')
  const rest = fraction === '000' ? '' : fraction.endsWith('0') ? fraction.slice(0, 2) : fraction
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return `${value < 0 ? '-' : ''}${grouped}${rest ? `,${rest}` : ''}`
}

/** 2027-01-20 → 20/01/2027 */
export const smsDate = (iso: string): string => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso)

/** A client paid on his project: amount, project, paid so far and what is left (when the agreement says), his page */
export type ClientPaid = { amount: number; projectRef: string; paid: number | null; rest: number | null }
export function clientPaidSms(d: ClientPaid, locale: NoticeLocale, host: string): string {
  const link = `${host}/${locale}/citoyen/chantier`
  const left = d.rest === null || d.paid === null ? null : d.rest
  if (locale === 'fr') {
    const state = left === null ? '' : left > 0 ? ` Payé: ${smsAmount(d.paid ?? 0)} DT, reste ${smsAmount(left)} DT.` : ' Tout est réglé.'
    return `AL LABINA: paiement de ${smsAmount(d.amount)} DT enregistré (${d.projectRef}).${state} ${link}`
  }
  const state = left === null ? '' : left > 0 ? ` خلّصت ${smsAmount(d.paid ?? 0)}، والباقي ${smsAmount(left)} د.ت.` : ' خلّصت الكلّ.'
  return `اللبنة: وصلنا خلاصك ${smsAmount(d.amount)} د.ت (${d.projectRef}).${state} ${link}`
}

/** A company's pack invoice is paid: amount, invoice, pack and until when */
export type PackPaid = { amount: number; invoiceRef: string; pack: string; until: string | null }
export function packPaidSms(d: PackPaid, locale: NoticeLocale, host: string): string {
  if (locale === 'fr') {
    const until = d.until ? ` valable au ${smsDate(d.until)}` : ''
    return `AL LABINA: facture ${d.invoiceRef} payée, ${smsAmount(d.amount)} DT. Pack ${d.pack}${until}. ${host}`
  }
  const until = d.until ? ` صالح حتّى ${smsDate(d.until)}` : ''
  return `اللبنة: وصلنا خلاص فاتورتك ${d.invoiceRef}، ${smsAmount(d.amount)} د.ت. باك ${d.pack}${until}. ${host}`
}

/** AL LABINA paid a partner: amount and his invoice */
export type PartnerPaid = { amount: number; invoiceRef: string }
export function partnerPaidSms(d: PartnerPaid, locale: NoticeLocale, host: string): string {
  if (locale === 'fr') return `AL LABINA: nous vous avons payé ${smsAmount(d.amount)} DT, facture ${d.invoiceRef}. ${host}`
  return `اللبنة: دفعنالك ${smsAmount(d.amount)} د.ت، فاتورة ${d.invoiceRef}. ${host}`
}
