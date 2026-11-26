import Link from 'next/link'
import { Card, Empty, Field, Flash, PageHeader, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, tdCls } from '@/components/ui'
import { deleteLotAction, saveLotAction, toggleLotAction } from '@/lib/actions/projects'
import { requireStaff } from '@/lib/auth'
import { getLots } from '@/lib/estimates'
import { formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { SCOPE_PARTS, isScopePart } from '@/lib/price-status'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).lots.title }
}

/** لوطات الأشغال (§5.3): تُضاف وتُعدَّل وتُحذف من هنا */
export default async function LotsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ edit?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'projects.read')
  const canManage = session.permissions.has('projects.lots')
  const base = `/${locale}/admin/lots`

  const [lots, { data: usage }] = await Promise.all([getLots(), sb().from('estimate_items').select('work_category_id')])
  const counts = new Map<string, number>()
  for (const row of (usage ?? []) as { work_category_id: string }[]) counts.set(row.work_category_id, (counts.get(row.work_category_id) ?? 0) + 1)
  const editing = sp.edit && isUuid(sp.edit) ? lots.find((l) => l.id === sp.edit) : undefined

  return (
    <>
      <PageHeader title={t.lots.title} lede={t.lots.lede} />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <Card>
        {lots.length === 0 ? (
          <Empty>{t.lots.empty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="ui-th">{t.categories.sort}</th>
                  <th className="ui-th">{t.estimates.lot}</th>
                  <th className="ui-th">{t.categories.code}</th>
                  <th className="ui-th">{t.scope.stagePart}</th>
                  <th className="ui-th">{t.lots.itemsCount}</th>
                  <th className="ui-th">{t.common.status}</th>
                  {canManage && <th className="ui-th">{t.common.actions}</th>}
                </tr>
              </thead>
              <tbody>
                {lots.map((l) => {
                  const used = counts.get(l.id) ?? 0
                  return (
                    <tr key={l.id} className={l.is_active ? '' : 'opacity-55'}>
                      <td className={`${tdCls} num text-muted`}>{formatNumber(l.sort)}</td>
                      <td className="ui-td">
                        <span className="font-bold text-brand">{nameOf(locale, l)}</span>
                        <span className="block text-xs text-faint">{locale === 'fr' ? l.name_ar : l.name_fr}</span>
                      </td>
                      <td className={`${tdCls} text-xs text-muted`}>{ltr(l.code)}</td>
                      <td id={`lot-${l.code}-part`} className="ui-td text-sm">
                        {isScopePart(l.stage_part) ? t.scope.parts[l.stage_part] : '—'}
                      </td>
                      <td className={`${tdCls} num`}>{formatNumber(used)}</td>
                      <td className="ui-td">
                        <Pill tone={l.is_active ? 'green' : 'gray'}>{l.is_active ? t.common.active : t.common.inactive}</Pill>
                      </td>
                      {canManage && (
                        <td className="ui-td">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link href={`${base}?edit=${l.id}`} className={`${btnGhost} ${btnSmall}`}>
                              {t.common.edit}
                            </Link>
                            <form action={toggleLotAction}>
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="id" value={l.id} />
                              <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                                {l.is_active ? t.common.disable : t.common.enable}
                              </button>
                            </form>
                            {/* اللوط المستعمل لا يُعرض له زرّ حذف: القاعدة سترفضه */}
                            {used === 0 && (
                              <form action={deleteLotAction}>
                                <input type="hidden" name="locale" value={locale} />
                                <input type="hidden" name="id" value={l.id} />
                                <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                                  {t.common.remove}
                                </button>
                              </form>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {canManage && <p className="mt-3 text-xs text-muted">{t.lots.deleteHint}</p>}
      </Card>

      {canManage && (
        <Card title={editing ? t.lots.editTitle : t.lots.newTitle} className="mt-5">
          <form action={saveLotAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <input type="hidden" name="locale" value={locale} />
            {editing && <input type="hidden" name="id" value={editing.id} />}
            <Field label={t.categories.nameAr}>
              <input id="lot-name-ar" name="name_ar" dir="rtl" required defaultValue={editing?.name_ar ?? ''} className="ui-input" />
            </Field>
            <Field label={t.categories.nameFr}>
              <input id="lot-name-fr" name="name_fr" dir="ltr" required defaultValue={editing?.name_fr ?? ''} className="ui-input" />
            </Field>
            <Field label={t.categories.sort} optional={t.common.optional}>
              <input id="lot-sort" name="sort" type="number" dir="ltr" defaultValue={editing?.sort ?? ''} className="ui-input" />
            </Field>
            <Field label={t.scope.stagePart} hint={t.scope.lotHint}>
              <select id="lot-part" name="stage_part" defaultValue={editing?.stage_part ?? 'finitions'} className="ui-input">
                {SCOPE_PARTS.map((part) => (
                  <option key={part} value={part}>
                    {t.scope.parts[part]}
                  </option>
                ))}
              </select>
            </Field>
            {editing && <input type="hidden" name="code" value={editing.code} />}
            <div className="flex gap-2">
              <button type="submit" className={btnPrimary}>
                {editing ? t.common.save : t.common.add}
              </button>
              {editing && (
                <Link href={base} className={btnGhost}>
                  {t.common.cancel}
                </Link>
              )}
            </div>
          </form>
        </Card>
      )}
    </>
  )
}
