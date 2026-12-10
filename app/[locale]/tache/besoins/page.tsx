import { Fold, NoSite, SitePicker, TacheFlash, TaskEmpty, TaskHead } from '@/components/tache/Parts'
import { Card, Pill, btnGold, btnPrimary, btnSmall } from '@/components/ui'
import { tacheNeedAction, tacheNeedArrivedAction } from '@/lib/actions/taches'
import { formatDate, formatQuantity, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { equipeDict } from '@/lib/i18n/esp-equipe'
import { tunisToday } from '@/lib/sites'
import { sb } from '@/lib/supabase'
import { NEED_STAGE_TONE, QUICK_MATERIALS } from '@/lib/tache'
import { pickSite, requireTask, taskSites } from '@/lib/tache-access'
import { siteNeeds } from '@/lib/tache-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: equipeDict(toLocale((await params).locale)).tasks.besoins.label }
}

/**
 * T5 «طلب مواد الورشة والنقل»: في 15 ثانية — زرّ المادّة (سمنت · رمل · قرافيي · حديد · آجر)، الكمّية، الوحدة، ونهار
 * الحاجة. يوصل وحدو لشاشة المشتريات (T7). تحتو الطلبات بألوانها: في الانتظار · تمّ الشراء · الكميون في الطريق ·
 * وصلت للورشة — و«✓ وصلت» يسجّل الاستلام.
 */
export default async function TacheNeedsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ chantier?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const w = equipeDict(locale)
  const x = w.t5
  const { scope } = await requireTask(locale, 'besoins')
  const sites = await taskSites(scope)
  const site = pickSite(sites, sp.chantier)
  const here = (id: string) => `/${locale}/tache/besoins?chantier=${id}`
  const codes = [...new Set(QUICK_MATERIALS.flatMap((m) => [...m.units]))]
  const [needs, { data: unitData }] = await Promise.all([site ? siteNeeds(site.id) : Promise.resolve([]), sb().from('material_units').select('code, symbol, name_ar, name_fr').in('code', codes)])
  const units = new Map(((unitData ?? []) as { code: string; symbol: string | null; name_ar: string; name_fr: string }[]).map((u) => [u.code, u]))
  const unitLabel = (code: string | null) => {
    const u = code ? units.get(code) : undefined
    return u ? (locale === 'fr' ? u.name_fr : u.name_ar) : (code ?? '')
  }

  return (
    <>
      <TaskHead code="T5" title={w.tasks.besoins.label} lede={w.tasks.besoins.desc} />
      <TacheFlash ok={sp.ok} err={sp.err} w={w} t={t} />
      <SitePicker sites={sites} current={site?.id ?? null} href={here} w={w} />

      {!site ? (
        <NoSite w={w} />
      ) : (
        // compact (09/12/2026): the form on one screen, the requests folded on a phone under their count
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-[1fr_1.3fr]">
          <Card title={x.newTitle} hint={sites.length > 1 ? undefined : `${site.name} · ${ltr(site.ref)}`}>
            <form id="t5-form" action={tacheNeedAction} className="grid gap-2.5 sm:gap-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="project_id" value={site.id} />
              <fieldset>
                <legend className="mb-1.5 font-display text-[0.8125rem] font-medium text-ink">{x.material}</legend>
                <div className="grid grid-cols-3 gap-2">
                  {QUICK_MATERIALS.map((m, i) => (
                    <label key={m.key} className="cursor-pointer">
                      <input type="radio" name="material_key" value={m.key} required defaultChecked={i === 0} className="peer sr-only" />
                      <span
                        data-material={m.key}
                        className="flex min-h-11 flex-col sm:min-h-14 items-center justify-center gap-0.5 rounded-[16px] border-[1.5px] border-line bg-white px-2 text-center font-display text-sm font-medium text-ink transition peer-checked:border-ink peer-checked:bg-ink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-gold-light"
                      >
                        {x.materials[m.key]}
                        <span className="text-[10px] font-normal opacity-70 max-sm:hidden">{m.units.slice(0, 3).map(unitLabel).join(' · ')}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {/* what, how much and in what: one row from 640px */}
              <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
                <label className="col-span-2 grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink sm:col-span-1">
                  {x.other}
                  <input name="other" maxLength={120} className="ui-input" />
                </label>
                <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                  {x.quantity}
                  <input id="t5-qty" name="quantity" required inputMode="decimal" dir="ltr" className="ui-input num" />
                </label>
                <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                  {x.unit}
                  <select id="t5-unit" name="unit" required className="ui-input">
                    {codes.map((c) => (
                      <option key={c} value={c}>
                        {unitLabel(c)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 items-end gap-3">
                <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                  {x.neededOn}
                  <input id="t5-date" type="date" name="needed_on" min={tunisToday()} className="ui-input" />
                </label>
                <label className="grid gap-1.5 font-display text-[0.8125rem] font-medium text-ink">
                  {x.note}
                  <input name="note" maxLength={400} className="ui-input" />
                </label>
              </div>
              <button id="t5-send" type="submit" className={`${btnGold} w-full`}>
                {x.send}
              </button>
            </form>
          </Card>

          <Fold id="t5-needs-fold" title={x.list} count={needs.length}>
            {needs.length === 0 ? (
              <TaskEmpty small icon="bricks" title={x.none} />
            ) : (
              <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0 lg:max-h-[30rem] lg:overflow-y-auto">
                <table id="t5-needs" className="w-full min-w-[34rem] border-collapse">
                  <thead>
                    <tr>
                      <th className="ui-th">{x.colMaterial}</th>
                      <th className="ui-th">{x.colQty}</th>
                      <th className="ui-th">{x.colStatus}</th>
                      <th className="ui-th">{x.colAction}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {needs.map((n) => (
                      <tr key={n.id} id={`n-${n.id}`}>
                        <td className="ui-td">
                          <span className="block font-display font-medium text-ink">{n.material_key ? (n.material_key === 'autre' ? n.need.split(' — ')[0] : x.materials[n.material_key as keyof typeof x.materials]) : n.need}</span>
                          <span className="num text-[11px] text-muted">{ltr(n.ref)}</span>
                          {n.needed_on && (
                            <span className="block text-[11px] text-muted">
                              {x.needed} {formatDate(n.needed_on)}
                            </span>
                          )}
                        </td>
                        <td className="ui-td num whitespace-nowrap">{n.quantity !== null ? `${formatQuantity(n.quantity)} ${unitLabel(n.unit)}` : '—'}</td>
                        <td className="ui-td">
                          <span data-stage={n.stage}>
                            <Pill tone={NEED_STAGE_TONE[n.stage]}>{x.stages[n.stage]}</Pill>
                          </span>
                          {n.supplier && (
                            <span className="mt-1 block text-[11px] text-muted">
                              {x.supplier}: {n.supplier}
                            </span>
                          )}
                          {n.transport && (
                            <span className="block text-[11px] text-muted">
                              {x.carrier}: {n.transport.carrier}
                              {n.transport.needed_on ? ` · ${formatDate(n.transport.needed_on)}` : ''}
                            </span>
                          )}
                          {n.stage === 'refused' && n.decision_note && <span className="mt-1 block text-[11px] text-bad">{n.decision_note}</span>}
                          {n.arrived_at && (
                            <span className="block text-[11px] text-muted">
                              {x.arrivedOn} {formatDate(n.arrived_at)}
                            </span>
                          )}
                        </td>
                        <td className="ui-td">
                          {(n.stage === 'bought' || n.stage === 'on_the_way') && (
                            <form action={tacheNeedArrivedAction}>
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="project_id" value={site.id} />
                              <input type="hidden" name="need_id" value={n.id} />
                              <button type="submit" className={`${n.stage === 'on_the_way' ? btnGold : btnPrimary} ${btnSmall} whitespace-nowrap`}>
                                {x.arrived}
                              </button>
                            </form>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Fold>
        </div>
      )}
    </>
  )
}
