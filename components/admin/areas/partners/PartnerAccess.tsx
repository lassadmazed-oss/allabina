import { Card, Field, Select, Submit } from '@/components/admin/kit'
import { issuePartnerCodeAction } from '@/lib/actions/suppliers'
import { resetAccountOf } from '@/lib/reset-accounts'
import { maskEmail } from '@/lib/password-reset'
import { fillText, ltr } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'

/**
 * استرجاع الدخول لشريك يدخل بالإيميل (المدير، 11/12/2026: تكملة #5 «agent calls me»): العون يتثبّت من الشريك
 * **بمكالمة على رقمه المسجّل**، ثمّ يبعث رمزاً على إيميلٍ **مكتوبٍ على حسابه** (الدخول أو ملفّ الشركة) بضغطة.
 * يبان فقط لمن له «suppliers.approve» ولملفٍّ له حساب؛ الرمز لا يراه العون، والشريك يرجّع كلمته وحده بعدها.
 * الفعل نفسه يفرض التثبّت والعنوان (issuePartnerCodeAction): هذه الواجهة لا تُرخي شيئاً.
 */
export default async function PartnerAccess({ locale, t, supplierId, userId, phone }: { locale: Locale; t: Dict; supplierId: string; userId: string; phone: string | null }) {
  const account = await resetAccountOf(userId)
  if (!account || account.emails.length === 0) return null
  const s = t.suppliers
  const one = account.emails.length === 1
  return (
    <Card id="account-reset" title={s.resetAccess} ai="key">
      <p className="aa-note aa-note--dim">{s.resetAccessHint}</p>
      <form action={issuePartnerCodeAction} className="mt-2 flex flex-col gap-3">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="supplier_id" value={supplierId} />
        {one ? (
          <>
            <input type="hidden" name="email" value={account.emails[0]} />
            <p className="aa-note">
              {s.resetTo}: <span className="num">{ltr(maskEmail(account.emails[0]))}</span>
            </p>
          </>
        ) : (
          <Field label={s.resetTo}>
            <Select name="email" defaultValue={account.emails[0]}>
              {account.emails.map((e) => (
                <option key={e} value={e}>
                  {ltr(maskEmail(e))}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <label className="aa-check">
          <input type="checkbox" name="confirmed" value="on" required />
          <span>{fillText(s.resetCall, { phone: ltr(phone ?? '—') })}</span>
        </label>
        <div>
          <Submit kind="gold">{s.resetSend}</Submit>
        </div>
      </form>
    </Card>
  )
}
