import Form from 'next/form'
import AmountWords from '@/components/AmountWords'
import { durationOf } from '@/lib/hasiba'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { editNames, type SendAnswer, type SendAnswers as Answers } from '@/components/espaces/client/send-answers'
import { formatMoney, formatNumber } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import { POOL_TEXT, poolTotalTag } from '@/lib/pool/estimate'

const OPTION = 'flex items-start gap-3 rounded-xl border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft'

/**
 * «ابعثلنا»: everything he answered, one answer a line, each with its own «بدّل» (owner 09/12/2026, point 1), and the
 * money: the total without and with tax, the three parts with their share, the duration and the quantities. Two folds,
 * so the send step still fits one screen. The data and the rules: `send-answers.ts`.
 *
 * A «بدّل» opens a sheet with that one question in a GET form to this same page (`next/form`: no full reload, the
 * address is replaced, the scroll stays); every other answer goes with it as a hidden field. A browser without JS
 * sends the same form as a plain GET and lands on the same page.
 */
export default function SendAnswers({ data, page, locale, t }: { data: Answers; page: string; locale: Locale; t: Dict }) {
  const s = t.v4espaces.send
  const h = t.hasiba
  const f = t.v4espaces.frame
  const { lines, money, keep } = data
  const sheetOf = (a: SendAnswer) => `send-a-${a.id}`
  // his stage's total on the simulator's basis: on the closed fold (its words are under it inside, with the other basis)
  const total = money.mode === 'ttc' ? money.ttc : money.ht

  return (
    <>
      <details id="send-answers" className="cx-ans">
        <summary>
          <b>{s.answers.replace('{n}', String(lines.length))}</b>
          <span className="cx-ans-sum">{lines.map((a) => a.value).join(' · ')}</span>
        </summary>
        <ul className="cx-ans-list">
          {lines.map((a) => (
            <li key={a.id} id={`send-a-${a.id}-line`}>
              <small>{a.label}</small>
              <b>{a.value}</b>
              {a.edit && (
                <SheetOpen target={a.edit.kind === 'sheet' ? a.edit.target : sheetOf(a)} className="cx-ans-edit" label={`${s.change}: ${a.label}`}>
                  {s.change}
                </SheetOpen>
              )}
            </li>
          ))}
        </ul>
      </details>

      <details id="send-money" className="cx-ans">
        <summary>
          <b>{h.total}</b>
          <span className="cx-ans-sum">
            <span className="num font-semibold text-ink">{formatMoney(total, locale)}</span> {money.mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt}
          </span>
        </summary>
        <div className="cx-ans-money">
          {money.pool && (
            <p className="cx-ans-words" id="send-pool">
              {POOL_TEXT.house[locale]} <span className="num">{formatMoney(money.pool.house, locale)}</span> <AmountWords amount={money.pool.house} locale={locale} block={false} /> + {POOL_TEXT.title[locale]}{' '}
              <span className="num">{formatMoney(money.pool.pool, locale)}</span> <AmountWords amount={money.pool.pool} locale={locale} block={false} /> · {poolTotalTag(money.mode, locale)}
            </p>
          )}
          <p className="cx-ans-words">
            {h.range}: {t.sim.between} <span className="num">{formatMoney(money.low, locale)}</span> <AmountWords amount={money.low} locale={locale} block={false} /> {t.sim.and}{' '}
            <span className="num">{formatMoney(money.high, locale)}</span> <AmountWords amount={money.high} locale={locale} block={false} />
          </p>
          <dl className="cx-ans-tax">
            <div id="send-ht">
              <dt>{t.sim.taxHt}</dt>
              <dd>
                <span className="num">{formatMoney(money.ht, locale)}</span>
                <AmountWords amount={money.ht} locale={locale} />
              </dd>
            </div>
            <div id="send-ttc">
              <dt>{t.sim.taxTtc}</dt>
              <dd>
                <span className="num">{formatMoney(money.ttc, locale)}</span>
                <AmountWords amount={money.ttc} locale={locale} />
              </dd>
            </div>
          </dl>
          <p className="cx-ans-h">
            {h.split} <small>({money.mode === 'ttc' ? t.sim.taxTtc : t.sim.taxHt})</small>
          </p>
          <ul className="cx-ans-parts">
            {money.parts.map((p) => (
              <li key={p.id} id={`send-part-${p.id}`} className={p.amount === null ? 'is-off' : undefined}>
                <span>{p.name}</span>
                {p.amount !== null ? (
                  <b>
                    <span className="num">{formatMoney(p.amount, locale)}</span> <em>{p.percent} %</em>
                    <AmountWords amount={p.amount} locale={locale} />
                  </b>
                ) : (
                  <b>{h.notIncluded}</b>
                )}
                <i style={{ ['--w' as string]: `${p.percent ?? 0}%` }} aria-hidden="true" />
              </li>
            ))}
          </ul>
          {money.duration && (
            <p id="send-duration" className="cx-ans-h">
              {h.duration}:{' '}
              <bdi dir="ltr" className="num">
                {durationOf(money.duration, h).min} – {durationOf(money.duration, h).max}
              </bdi>{' '}
              {durationOf(money.duration, h).unit}
            </p>
          )}
          {money.quantities.length > 0 && (
            <>
              <p className="cx-ans-h">{h.quantities}</p>
              <dl id="send-quantities" className="cx-ans-q">
                {money.quantities.map(([label, value, unit]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>
                      <span className="num">{value}</span> {unit}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
          <p className="cx-ans-note">{t.sim.laborIncluded}</p>
        </div>
      </details>

      {/* one sheet per answer: that one question, the others carried as they are */}
      {lines.map((a) => {
        const edit = a.edit
        if (!edit || edit.kind === 'sheet') return null
        const mine = editNames(edit)
        const carried = keep
          .filter(([name]) => !mine.includes(name))
          .map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)
        // the way: each card is its own form, the method and its walls sent together (lib/ds/build-way.ts)
        if (edit.kind === 'pairs') {
          return (
            <Sheet key={a.id} id={sheetOf(a)} title={a.label} closeLabel={f.close}>
              <div className="grid gap-2" id={`${sheetOf(a)}-form`}>
                {edit.options.map((o) => (
                  <Form key={o.value} action={page} replace scroll={false} data-keep-scroll="true">
                    {carried}
                    {o.set.map(([name, value]) => (
                      <input key={name} type="hidden" name={name} value={value} />
                    ))}
                    <button type="submit" className={`${OPTION} w-full text-start aria-pressed:border-brand aria-pressed:bg-brand-soft`} aria-pressed={o.value === edit.current} data-way={o.value}>
                      {/* the simulator card's details (owner: «don't strip the details»): the badge, then each line */}
                      <span className="grid gap-1">
                        <b className="text-sm font-semibold">{o.label}</b>
                        {o.badge && (
                          <em className="justify-self-start rounded-full bg-gold-soft px-2 py-0.5 text-xs font-semibold not-italic text-ink" data-way-badge>
                            {o.badge}
                          </em>
                        )}
                        {o.details.map((line) => (
                          <small key={line} className="text-xs leading-snug text-ink-soft">
                            {line}
                          </small>
                        ))}
                      </span>
                    </button>
                  </Form>
                ))}
                <p className="es-quiet-line text-center">{s.applyNote}</p>
              </div>
            </Sheet>
          )
        }
        return (
          <Sheet key={a.id} id={sheetOf(a)} title={a.label} closeLabel={f.close}>
            {/* data-keep-scroll: the site's page change (components/NavProgress.tsx) leaves the page where it is */}
            <Form action={page} replace scroll={false} data-keep-scroll="true" className="grid gap-3" id={`${sheetOf(a)}-form`}>
              {carried}
              {edit.kind === 'choice' &&
                (edit.options.length > 12 ? (
                  <select name={edit.name} defaultValue={edit.current} aria-label={a.label} className="ui-input">
                    {edit.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <fieldset className={`grid gap-2 ${edit.options.every((o) => !o.hint && o.label.length < 18) ? 'grid-cols-2' : ''}`}>
                    <legend className="sr-only">{a.label}</legend>
                    {edit.options.map((o) => (
                      <label key={o.value} className={OPTION}>
                        <input type="radio" name={edit.name} value={o.value} required defaultChecked={o.value === edit.current} className="mt-1 accent-brand" />
                        <span className="grid">
                          <b className="text-sm font-semibold">{o.label}</b>
                          {o.hint && <small className="text-xs text-ink-soft">{o.hint}</small>}
                        </span>
                      </label>
                    ))}
                  </fieldset>
                ))}
              {edit.kind === 'number' && (
                <label className="grid gap-1 text-sm font-semibold">
                  {a.label}
                  <span className="flex items-center gap-2">
                    <input type="number" name={edit.name} required min={edit.min} max={edit.max} step="any" inputMode="decimal" dir="ltr" defaultValue={edit.current} className="ui-input num" />
                    <span className="text-ink-soft">{edit.unit}</span>
                  </span>
                  <small className="font-normal text-ink-soft" dir="ltr">
                    {formatNumber(edit.min)} – {formatNumber(edit.max)} {edit.unit}
                  </small>
                </label>
              )}
              {edit.kind === 'toggles' && (
                <fieldset className="grid gap-2">
                  <legend className="sr-only">{a.label}</legend>
                  {/* a box left empty means «no», not the calculator's default (lib/hasiba.ts, h_set) */}
                  <input type="hidden" name="h_set" value="1" />
                  {edit.options.map((o) => (
                    <label key={o.name} className={OPTION}>
                      <input type="checkbox" name={o.name} value="1" defaultChecked={o.on} className="mt-1 accent-brand" />
                      <span className="grid">
                        <b className="text-sm font-semibold">{o.label}</b>
                        {o.hint && <small className="text-xs text-ink-soft">{o.hint}</small>}
                      </span>
                    </label>
                  ))}
                </fieldset>
              )}
              <button type="submit" className="es-btn es-btn-ink es-btn-block">
                {s.apply}
              </button>
              <p className="es-quiet-line text-center">{s.applyNote}</p>
            </Form>
          </Sheet>
        )
      })}
    </>
  )
}
