import Link from 'next/link'
import { Amount, Steps, TacheFlash, TaskEmpty, TaskHead } from '@/components/tache/Parts'
import { Banner, Card, Pill, btnGhost, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { tacheMetreAddAction, tacheMetrePasteAction, tacheMetreQtyAction, tacheMetreSendAction } from '@/lib/actions/taches'
import { formatDate, formatQuantity, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { equipeDict } from '@/lib/i18n/esp-equipe'
import { requireTask } from '@/lib/tache-access'
import { metreFile, metreFiles } from '@/lib/tache-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: equipeDict(toLocale((await params).locale)).tasks.devis.label }
}

/**
 * T8 «المتري وإعداد الديفي»: الملفّات اللي تستنّى المتري برك، بالبلان واختيارات الحريف من الكاتالوج. جدول المتري مربوط
 * بأسوام المرجع (مكتبة البنود: يد عاملة + سلعة — موش سوم البيع)، و«ابعث الديفي للمدير للموافقة». بلا كوميرسيال ولا
 * مالية: الديفي وحسابو (الهامش، الأسوام النهائية) يقعدو عند اللي يصادق.
 */
export default async function TacheDevisPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ metre?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const w = equipeDict(locale)
  const x = w.t8
  await requireTask(locale, 'devis')
  const base = `/${locale}/tache/devis`
  const file = sp.metre && isUuid(sp.metre) ? await metreFile(sp.metre) : null

  if (!file) {
    const files = await metreFiles()
    return (
      <>
        <TaskHead code="T8" title={w.tasks.devis.label} lede={w.tasks.devis.desc} />
        <TacheFlash ok={sp.ok} err={sp.err} w={w} t={t} />
        <Steps steps={x.steps} at={0} />
        {files.length === 0 ? (
          <TaskEmpty id="t8-empty" icon="calculator" title={x.none} text={x.noneText} />
        ) : (
          <Card title={x.files}>
            <ul id="t8-files" className="grid gap-2 sm:grid-cols-2">
              {files.map((f) => (
                <li key={f.id}>
                  <Link href={`${base}?metre=${f.id}`} className="flex h-full items-center justify-between gap-3 rounded-[16px] border-[1.5px] border-line bg-white px-4 py-3 transition hover:border-ink">
                    <span className="min-w-0">
                      <span className="block truncate font-display text-sm font-medium text-ink">{f.project?.name ?? f.title ?? f.ref}</span>
                      <span className="num text-xs text-muted">
                        {ltr(f.ref)} · {f.project ? ltr(f.project.ref) : ''} · {formatDate(f.created_at)}
                      </span>
                      <span className="block text-xs text-muted">
                        <span className="num">{f.lines}</span> {x.lines}
                      </span>
                    </span>
                    {f.submitted_at ? <Pill tone="blue">{x.sent}</Pill> : <span className={`${btnPrimary} ${btnSmall} shrink-0`}>{x.open}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </>
    )
  }

  const { metre, project, lines, total, plans, choices } = file
  const frozen = metre.status !== 'draft' || !!metre.estimate_id || !!metre.version_id
  const sent = !!metre.submitted_at

  return (
    <>
      <TaskHead code="T8" title={project.name} lede={`${ltr(metre.ref)} · ${ltr(project.ref)}${project.built_area_m2 ? ` · ${formatQuantity(project.built_area_m2)} m²` : ''}`}>
        {sent && <Pill tone="blue">{x.sent}</Pill>}
      </TaskHead>
      <TacheFlash ok={sp.ok} err={sp.err} w={w} t={t} />
      <Steps steps={x.steps} at={sent ? 3 : lines.some((l) => (l.quantity ?? 0) > 0) ? 1 : 0} />

      <div className="grid gap-4 lg:grid-cols-[1fr_2.4fr]">
        <div className="grid content-start gap-4">
          <Card title={x.plan}>
            {plans.length === 0 ? (
              <TaskEmpty small icon="blueprint" title={x.noPlan} />
            ) : (
              <ul id="t8-plans" className="grid gap-2">
                {plans.map((p) => (
                  <li key={p.id}>
                    <a href={`/api/files/project/${p.id}`} target="_blank" rel="opener" className={`${p.id === metre.plan_document_id ? btnGold : btnGhost} ${btnSmall} w-full justify-start`}>
                      {p.title}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title={x.choices}>
            {choices.length === 0 ? (
              <TaskEmpty small icon="palette" title={x.noChoices} />
            ) : (
              <ul id="t8-choices" className="grid gap-1.5 text-sm">
                {choices.map((c) => (
                  <li key={c.ref} className="flex items-start justify-between gap-2 border-b border-line pb-1.5">
                    <span className="min-w-0">
                      <span className="block text-ink">{c.name}</span>
                      <span className="text-[11px] text-muted">{c.company}</span>
                    </span>
                    <span className="num shrink-0 text-xs text-ink-soft">× {formatQuantity(c.quantity)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="grid content-start gap-4">
          <section id="metre" className="card rounded-[22px] border border-line bg-surface p-4 shadow-xs sm:p-5">
            <h2 className="display mb-3 text-[1.05rem] font-semibold text-ink">{x.table}</h2>
            {frozen && (
              <div className="mb-3">
                <Banner tone="info">{w.err.metre_frozen}</Banner>
              </div>
            )}
            <form action={tacheMetreQtyAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="metre_id" value={metre.id} />
              <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                <table id="t8-table" className="w-full min-w-[44rem] border-collapse">
                  <thead>
                    <tr>
                      <th className="ui-th">{x.code}</th>
                      <th className="ui-th">{x.designation}</th>
                      <th className="ui-th">{x.unit}</th>
                      <th className="ui-th">{x.qty}</th>
                      <th className="ui-th">{x.refPrice}</th>
                      <th className="ui-th">{x.lineCost}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l) => (
                      <tr key={l.id} id={`l-${l.id}`}>
                        <td className="ui-td num text-xs whitespace-nowrap" dir="ltr">
                          {l.code ?? '—'}
                        </td>
                        <td className="ui-td">{l.designation}</td>
                        <td className="ui-td text-xs">{l.unit}</td>
                        <td className="ui-td">
                          <input name={`q_${l.id}`} defaultValue={l.quantity === null ? '' : String(l.quantity)} disabled={frozen} inputMode="decimal" dir="ltr" aria-label={`${x.qty} ${l.code ?? ''}`} className="ui-input num min-h-9 w-24 text-sm" />
                        </td>
                        <td className="ui-td">
                          {l.labor === null && l.supply === null ? (
                            <Pill tone="red">{x.missing}</Pill>
                          ) : (
                            <>
                              <Amount n={(l.labor ?? 0) + (l.supply ?? 0)} locale={locale} />
                              {l.status !== 'confirmed' && <Pill tone="amber">{x.provisional}</Pill>}
                            </>
                          )}
                        </td>
                        <td className="ui-td">{l.cost !== null ? <Amount n={l.cost} locale={locale} className="text-ink" /> : <span className="text-xs text-muted">—</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={5} className="ui-td text-end font-display text-sm font-medium text-ink">
                        {x.cost}
                      </td>
                      <td className="ui-td">
                        <Amount id="t8-total" n={total} locale={locale} className="text-ink" />
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              {!frozen && lines.length > 0 && (
                <button id="t8-save" type="submit" className={`${btnPrimary} mt-3`}>
                  {x.saveQty}
                </button>
              )}
            </form>
          </section>

          {!frozen && (
            <div id="ajout" className="grid gap-4 md:grid-cols-2">
              <Card title={x.addLine}>
                <form action={tacheMetreAddAction} className="grid gap-2">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="metre_id" value={metre.id} />
                  <input id="t8-code" name="code" required placeholder={x.addCode} dir="ltr" className="ui-input" />
                  <input name="quantity" required placeholder={x.qty} inputMode="decimal" dir="ltr" className="ui-input num" />
                  <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                    {x.add}
                  </button>
                </form>
              </Card>
              <Card title={x.paste}>
                <form action={tacheMetrePasteAction} className="grid gap-2">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="metre_id" value={metre.id} />
                  <textarea name="text" required rows={4} dir="ltr" className="ui-input font-mono text-xs" />
                  <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                    {x.pasteGo}
                  </button>
                </form>
              </Card>
            </div>
          )}

          {!frozen && (
            <form action={tacheMetreSendAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="metre_id" value={metre.id} />
              <button id="t8-send" type="submit" className={`${btnGold} w-full`}>
                {sent ? `${x.sent} ✓ — ${x.send}` : x.send}
              </button>
            </form>
          )}
        </div>
      </div>
    </>
  )
}
