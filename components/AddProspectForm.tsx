'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { addProspectAction, type AddProspectState } from '@/lib/actions/prospects'
import { Banner, Field, btnGhost, btnPrimary, inputCls } from '@/components/ui'

type Option = { code: string; name: string }

/**
 * جهة جديدة في الـCRM. «الـERP ينبّه للتكرار قبل خلق بطاقة ثانية»: كي يلقى نفس الاسم، التليفون ولّا الإيميل،
 * يوري الموجود ويستنّى «موش هي: زيد البطاقة» قبل ما يزيد.
 */
export default function AddProspectForm({
  locale,
  defaultTrade,
  trades,
  governorates,
  w,
  errors,
}: {
  locale: string
  defaultTrade: string
  trades: Option[]
  governorates: Option[]
  w: {
    name: string
    trade: string
    phone: string
    email: string
    contactName: string
    governorate: string
    source: string
    speciality: string
    note: string
    optional: string
    add: string
    dupTitle: string
    dupHint: string
    dupProspect: string
    dupPartner: string
    dupConfirm: string
  }
  errors: Record<string, string>
}) {
  const [state, action, pending] = useActionState<AddProspectState, FormData>(addProspectAction, {})
  const v = state.values
  const dupes = state.duplicates ?? []

  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="locale" value={locale} />
      {state.error && (
        <div className="sm:col-span-2">
          <Banner tone="bad">{errors[state.error] ?? errors.generic}</Banner>
        </div>
      )}
      {dupes.length > 0 && (
        <div id="add-duplicates" className="sm:col-span-2">
          {/* قائمة داخل التنبيه: div، موش Banner (هو <p> وما يقبلش <ul>) */}
          <div role="status" className="rounded-lg border border-warn/25 bg-warn-soft px-4 py-2.5 text-sm font-medium text-warn">
            <p className="font-semibold">{w.dupTitle}</p>
            <p className="text-sm">{w.dupHint}</p>
            <ul className="mt-1 grid gap-0.5 text-sm">
              {dupes.map((d) => (
                <li key={d.id}>
                  <Link
                    href={d.kind === 'prospect' ? `/${locale}/admin/prospection/${d.ref}` : `/${locale}/admin/fournisseurs/${d.id}`}
                    className="underline underline-offset-4"
                  >
                    {d.name}
                  </Link>{' '}
                  <span dir="ltr" className="num text-xs">
                    {d.ref}
                  </span>{' '}
                  · {d.kind === 'prospect' ? w.dupProspect : w.dupPartner}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <Field label={w.name}>
        <input id="np-name" name="company_name" required minLength={2} maxLength={160} defaultValue={v?.company_name ?? ''} className={inputCls} />
      </Field>
      <Field label={w.trade} optional={w.optional}>
        <select name="trade" defaultValue={v?.trade ?? defaultTrade} className={inputCls}>
          <option value="">—</option>
          {trades.map((x) => (
            <option key={x.code} value={x.code}>
              {x.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label={w.contactName} optional={w.optional}>
        <input name="contact_name" maxLength={120} defaultValue={v?.contact_name ?? ''} className={inputCls} />
      </Field>
      <Field label={w.phone} optional={w.optional}>
        <input id="np-phone" name="phone" inputMode="tel" dir="ltr" defaultValue={v?.phone ?? ''} className={`${inputCls} num`} />
      </Field>
      <Field label={w.email} optional={w.optional}>
        <input name="email" type="email" dir="ltr" defaultValue={v?.email ?? ''} className={inputCls} />
      </Field>
      <Field label={w.governorate} optional={w.optional}>
        <select name="governorate" defaultValue={v?.governorate ?? ''} className={inputCls}>
          <option value="">—</option>
          {governorates.map((g) => (
            <option key={g.code} value={g.code}>
              {g.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label={w.source} optional={w.optional}>
        <input name="source" maxLength={160} defaultValue={v?.source ?? ''} className={inputCls} />
      </Field>
      <Field label={w.speciality} optional={w.optional}>
        <input name="speciality" dir="auto" maxLength={600} defaultValue={v?.speciality ?? ''} className={inputCls} />
      </Field>
      <div className="sm:col-span-2">
        <Field label={w.note} optional={w.optional}>
          <input name="note" maxLength={500} defaultValue={v?.note ?? ''} className={inputCls} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        {dupes.length > 0 ? (
          <button type="submit" name="confirm_duplicate" value="1" disabled={pending} className={btnGhost}>
            {w.dupConfirm}
          </button>
        ) : (
          <button type="submit" disabled={pending} className={btnPrimary}>
            {w.add}
          </button>
        )}
      </div>
    </form>
  )
}
