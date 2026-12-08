import { toAsciiDigits } from '@/lib/format'

/**
 * Fields that clean what is typed into them (owner 08/12/2026: «when I type multiple numbers in one field it doesn't
 * work»). One rule for all of them: accept any speed, any paste and any keyboard, and only tidy the value when the
 * keyboard is not in the middle of a word. Android keyboards send digits as composition text; rewriting the value
 * during a composition drops or doubles digits.
 *
 * Pure helpers (server and browser) plus one browser helper, `paintAfterTyping`.
 */

/** Arabic-Indic (٠–٩) and Persian (۰–۹) digits become 0–9; everything that is not a digit goes */
export const onlyDigits = (v: string): string => toAsciiDigits(String(v ?? '')).replace(/\D/g, '')

/** A code (SMS 6, recovery key 8): digits only, at most `n`, whether typed, pasted («482-915», «Code : 482915») or filled from the SMS */
export const codeDigits = (v: string, n: number): string => onlyDigits(v).slice(0, n)

/** A Tunisian number as typed or pasted («+216 98 123 456», «0021698123456», «98-123-456», «٩٨١٢٣٤٥٦»): its 8 local digits */
export function telDigits(v: string): string {
  let d = onlyDigits(v)
  if (d.length > 8 && d.startsWith('00216')) d = d.slice(5)
  else if (d.length > 8 && d.startsWith('216')) d = d.slice(3)
  return d.slice(0, 8)
}

/** «98 123 456» */
export const telSpaced = (d: string): string => [d.slice(0, 2), d.slice(2, 5), d.slice(5, 8)].filter(Boolean).join(' ')

/**
 * Browser: runs `paint` (which may rewrite the value) after each piece of typing, but never during a composition. It
 * runs again when the composition ends and when the field loses focus.
 */
export function paintAfterTyping(input: HTMLInputElement, paint: () => void, on?: AddEventListenerOptions): void {
  let composing = false
  input.addEventListener('compositionstart', () => (composing = true), on)
  input.addEventListener(
    'compositionend',
    () => {
      composing = false
      paint()
    },
    on,
  )
  input.addEventListener(
    'input',
    (e) => {
      if (composing || (e as InputEvent).isComposing) return
      paint()
    },
    on,
  )
  input.addEventListener(
    'blur',
    () => {
      composing = false
      paint()
    },
    on,
  )
}
