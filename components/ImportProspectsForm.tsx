'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { importProspectsAction, type ImportState } from '@/lib/actions/prospects'
import { Banner, Field, btnGhost, btnPrimary, inputCls } from '@/components/ui'

type Option = { code: string; name: string }

/**
 * إدخال قائمة من Excel (الـCRM، الدفعة الثانية، 25/11/2026): «ثبّت» يورّي كلّ سطر بحالو، «زيد الجديدة» يزيد اللي
 * ما يشبهوا حتّى حدّ عندنا وما فيهمش غلطة. نفس اللصقة تقعد في الخانة بين الزوز.
 */
export default function ImportProspectsForm({
  locale,
  trades,
  governorates,
  owners,
  defaultOwner,
  defaultBatch,
  w,
  errors,
}: {
  locale: string
  trades: Option[]
  governorates: Option[]
  owners: { id: string; full_name: string }[]
  defaultOwner: string
  defaultBatch: string
  w: {
    text: string
    textHint: string
    defaults: string
    trade: string
    governorate: string
    batch: string
    batchHint: string
    owner: string
    noOwner: string
    any: string
    check: string
    add: string
    resultTitle: string
    headerFound: string
    tooMany: string
    line: string
    name: string
    phone: string
    state: string
    fresh: string
    dupProspect: string
    dupPartner: string
    repeat: string
    problems: Record<string, string>
    warnings: Record<string, string>
    counts: string
    skipped: string
    nothing: string
    noTrade: string
  }
  errors: Record<string, string>
}) {
  const [state, action, pending] = useActionState<ImportState, FormData>(importProspectsAction, {})
  const v = state.values
  const preview = state.preview
  const tradeName = new Map(trades.map((x) => [x.code, x.name]))
  const govName = new Map(governorates.map((x) => [x.code, x.name]))

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="locale" value={locale} />
      {state.error && <Banner tone="bad">{errors[state.error] ?? errors.generic}</Banner>}
      <Field label={w.text} hint={w.textHint}>
        <textarea id="import-text" name="text" required rows={10} dir="auto" defaultValue={v?.text ?? ''} className={`${inputCls} font-mono text-xs`} />
      </Field>
      <fieldset className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-2">
        <legend className="px-1 text-xs font-semibold text-ink-soft">{w.defaults}</legend>
        <Field label={w.trade}>
          <select id="import-trade" name="trade" defaultValue={v?.trade ?? ''} className="ui-input">
            <option value="">—</option>
            {trades.map((x) => (
              <option key={x.code} value={x.code}>
                {x.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={w.governorate}>
          <select id="import-governorate" name="governorate" defaultValue={v?.governorate ?? ''} className="ui-input">
            <option value="">—</option>
            {governorates.map((g) => (
              <option key={g.code} value={g.code}>
                {g.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={w.batch} hint={w.batchHint}>
          <input id="import-batch" name="source" maxLength={160} defaultValue={v?.source ?? defaultBatch} className="ui-input" />
        </Field>
        <Field label={w.owner}>
          <select id="import-owner" name="owner_id" defaultValue={v?.owner_id ?? defaultOwner} className="ui-input">
            <option value="">{w.noOwner}</option>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.full_name}
              </option>
            ))}
          </select>
        </Field>
      </fieldset>

      {preview && (
        <section id="import-preview" className="grid gap-3">
          <h2 className="text-base font-semibold text-ink">{w.resultTitle}</h2>
          {preview.header && <p className="text-xs text-muted">{w.headerFound}</p>}
          {preview.tooMany && <Banner tone="warn">{w.tooMany}</Banner>}
          <p id="import-addable" className="text-sm">
            <span className="num display text-2xl font-bold text-brand">{preview.addable}</span> {w.counts}
            <span className="text-muted"> / {preview.rows.length}</span>
          </p>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-sm">
              <thead className="bg-surface-2 text-xs text-muted">
                <tr>
                  <th className="px-2 py-1.5 text-start">{w.line}</th>
                  <th className="px-2 py-1.5 text-start">{w.name}</th>
                  <th className="px-2 py-1.5 text-start">{w.trade}</th>
                  <th className="px-2 py-1.5 text-start">{w.phone}</th>
                  <th className="px-2 py-1.5 text-start">{w.governorate}</th>
                  <th className="px-2 py-1.5 text-start">{w.state}</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => {
                  const ok = r.problems.length === 0 && !r.duplicate && r.repeatOf === null
                  return (
                    <tr key={r.line} data-ok={ok ? '1' : '0'} className="border-t border-line align-top">
                      <td className="num px-2 py-1.5 text-muted">{r.line}</td>
                      <td className="px-2 py-1.5">
                        <bdi>{r.company_name || '—'}</bdi>
                      </td>
                      <td className="px-2 py-1.5">{r.trade ? (tradeName.get(r.trade) ?? r.trade) : w.noTrade}</td>
                      <td dir="ltr" className="num px-2 py-1.5 text-start">
                        {r.phone ?? '—'}
                      </td>
                      <td className="px-2 py-1.5">{r.governorate ? (govName.get(r.governorate) ?? r.governorate) : '—'}</td>
                      <td className="px-2 py-1.5">
                        {r.problems.map((x) => (
                          <p key={x} className="font-semibold text-bad">
                            {w.problems[x]}
                          </p>
                        ))}
                        {r.duplicate && (
                          <p className="text-warn">
                            {r.duplicate.kind === 'prospect' ? w.dupProspect : w.dupPartner}:{' '}
                            {r.duplicate.kind === 'prospect' ? (
                              <Link href={`/${locale}/admin/prospection/${r.duplicate.ref}`} className="underline underline-offset-4">
                                <bdi>{r.duplicate.name}</bdi>
                              </Link>
                            ) : (
                              <bdi>{r.duplicate.name}</bdi>
                            )}{' '}
                            <span dir="ltr" className="num text-xs">
                              {r.duplicate.ref}
                            </span>
                          </p>
                        )}
                        {r.repeatOf !== null && (
                          <p className="text-warn">
                            {w.repeat} <span className="num">{r.repeatOf}</span>
                          </p>
                        )}
                        {ok && <p className="font-semibold text-ok">{w.fresh}</p>}
                        {r.warnings.map((x) => (
                          <p key={x} className="text-xs text-muted">
                            {w.warnings[x]}
                          </p>
                        ))}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">{preview.addable > 0 ? w.skipped : w.nothing}</p>
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="submit" name="step" value="check" disabled={pending} className={preview ? btnGhost : btnPrimary}>
          {w.check}
        </button>
        {preview && preview.addable > 0 && (
          <button id="import-add" type="submit" name="step" value="add" disabled={pending} className={btnPrimary}>
            {w.add} ({preview.addable})
          </button>
        )}
      </div>
    </form>
  )
}
