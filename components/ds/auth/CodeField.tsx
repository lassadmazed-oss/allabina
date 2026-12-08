import '@/styles/v4/auth-code.css'

/**
 * The code (6-digit SMS) and the recovery key (8 digits) in ONE field (owner 08/12/2026: «when I type multiple numbers
 * in one field it doesn't work, fix it»). The old one-box-per-digit row moved the focus after each digit, so only slow
 * typing worked. Now it is one field, like «الإعدادات» (.cst-otp): it takes any typing speed, a paste or the SMS
 * autofill. Spaces and dashes go and Arabic digits become 0–9 (AuthRuntime, lib/typing.ts). The SMS code sends itself
 * once it is complete.
 *
 * No maxLength: a pasted «Code : 482 915» would be cut before it is cleaned; the runtime keeps `n` digits. The server
 * still reads `code` (getAll('code').join('')), so nothing changes there.
 */
export default function CodeField({
  id,
  n,
  describedBy,
  autoFocus,
}: {
  id: string
  /** how many digits: 6 (SMS) or 8 (recovery key) */
  n: number
  describedBy?: string
  autoFocus?: boolean
}) {
  return (
    <input
      className="ax-code"
      id={id}
      name="code"
      type="text"
      dir="ltr"
      inputMode="numeric"
      autoComplete="one-time-code"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      enterKeyHint="done"
      required
      minLength={n}
      placeholder={'•'.repeat(n)}
      data-codebox={n}
      data-autofocus={autoFocus ? 'always' : undefined}
      aria-describedby={describedBy}
    />
  )
}
