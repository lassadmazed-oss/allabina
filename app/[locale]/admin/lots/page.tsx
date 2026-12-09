import Link from 'next/link'
import { Field, Pill, btnDanger, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import { Btn, Empty, Notice, PageHead, Sheet, Table, btn, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import FieldMessages from '@/components/admin/kit/FieldMessages'
import { deleteLotAction, saveLotAction, toggleLotAction } from '@/lib/actions/projects'
import { requireStaff } from '@/lib/auth'
import { getLots } from '@/lib/estimates'
import { formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { NAME_FR_RULE } from '@/lib/input-rules'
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
  searchParams: Promise<{ edit?: string; remove?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'projects.read')
  const canManage = session.permissions.has('projects.lots')
  const base = `/${locale}/admin/lots`

  const [lots, { data: usage }] = await Promise.all([getLots(), sb().from('estimate_items').select('work_category_id')])
  const counts = new Map<string, number>()
  for (const row of (usage ?? []) as { work_category_id: string }[])
    counts.set(row.work_category_id, (counts.get(row.work_category_id) ?? 0) + 1)
  const editing = sp.edit && isUuid(sp.edit) ? lots.find((l) => l.id === sp.edit) : undefined
  // deleting is for good: «remove» asks first, in a sheet (`?remove=<id>`), not window.confirm (manager 09/12, sweep finding 4)
  const removing = canManage && sp.remove && isUuid(sp.remove) ? lots.find((l) => l.id === sp.remove && !counts.get(l.id)) : undefined

  // compact (manager 09/12/2026, «admin compact»): no lede; the lots in one box, the delete rule at its top (whole: a phone
  // cut the title's line); «new lot» and «edit» open the form in a sheet (`?edit=` opens it filled, as before)
  const FORM_SHEET = 'lot-form'
  const REMOVE_SHEET = 'lot-remove'
  const cols: Col[] = [
    {
      key: 'sort',
      label: t.categories.sort,
      num: true,
      phone: 'hide',
      width: '4rem',
    },
    { key: 'name', label: t.estimates.lot, phone: 'title' },
    { key: 'code', label: t.categories.code, phone: 'hide', width: '10rem' },
    { key: 'part', label: t.scope.stagePart, phone: 'meta', width: '10rem' },
    {
      key: 'used',
      label: t.lots.itemsCount,
      phone: 'meta',
      num: true,
      align: 'end',
      width: '7rem',
    },
    { key: 'status', label: t.common.status, phone: 'meta', width: '7rem' },
  ]
  const rows = lots.map((l) => {
    const used = counts.get(l.id) ?? 0
    return {
      key: l.id,
      tone: l.is_active ? undefined : ('dim' as const),
      cells: {
        sort: <span className="text-muted">{formatNumber(l.sort)}</span>,
        name: (
          <>
            <span className="font-bold text-brand">{nameOf(locale, l)}</span>
            <span className="block text-xs font-normal text-faint">{locale === 'fr' ? l.name_ar : l.name_fr}</span>
          </>
        ),
        code: <span className="num text-xs text-muted">{ltr(l.code)}</span>,
        part: <span id={`lot-${l.code}-part`}>{isScopePart(l.stage_part) ? t.scope.parts[l.stage_part] : '—'}</span>,
        used: formatNumber(used),
        status: <Pill tone={l.is_active ? 'green' : 'gray'}>{l.is_active ? t.common.active : t.common.inactive}</Pill>,
      },
      actions: canManage ? (
        <span className="flex flex-wrap items-center gap-2">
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
            <Link href={`${base}?remove=${l.id}`} scroll={false} className={`${btnDanger} ${btnSmall}`}>
              {t.common.remove}
            </Link>
          )}
        </span>
      ) : undefined,
    }
  })

  return (
    <>
      <PageHead
        title={t.lots.title}
        action={
          canManage ? (
            editing ? (
              <Link href={base} className={btn('gold', 'sm')}>
                {t.lots.newTitle}
              </Link>
            ) : (
              <Btn sheet={FORM_SHEET} kind="gold" size="sm">
                {t.lots.newTitle}
              </Btn>
            )
          ) : undefined
        }
      />
      <Notice ok={sp.ok} err={sp.err} t={t} />

      {lots.length === 0 ? (
        <Empty ai="bricks" title={t.lots.empty} />
      ) : (
        <Fit className="ak-fit--card" label={t.lots.title}>
          {canManage && <p className="aa-box-note">{t.lots.deleteHint}</p>}
          <Table cols={cols} rows={rows} caption={t.lots.title} actionsLabel={t.common.actions} />
        </Fit>
      )}

      {canManage && (
        <Sheet
          id={FORM_SHEET}
          title={editing ? t.lots.editTitle : t.lots.newTitle}
          kicker={editing ? nameOf(locale, editing) : undefined}
          defaultOpen={!!editing || !!sp.err}
          closeHref={editing || sp.err ? base : undefined}
          closeLabel={t.v4admin.close}
          notice={<Notice err={sp.err} t={t} />}
        >
          {/* key: النموذج يُعاد من الصفر حين يتبدّل اللوط المعدَّل */}
          <form key={editing?.id ?? 'new'} action={saveLotAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            {editing && <input type="hidden" name="id" value={editing.id} />}
            {editing && <input type="hidden" name="code" value={editing.code} />}
            {/* the server's rules checked on the page: a refusal never empties the form (manager 09/12, sweep finding 2) */}
            <FieldMessages
              messages={{ name_ar: t.err.name_required, name_fr: editing ? t.err.name_required : t.err.name_fr_latin }}
              fallback={t.err.generic}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t.categories.nameAr}>
                <input
                  id="lot-name-ar"
                  name="name_ar"
                  dir="rtl"
                  required
                  minLength={2}
                  defaultValue={editing?.name_ar ?? ''}
                  className="ui-input"
                />
              </Field>
              <Field label={t.categories.nameFr}>
                <input
                  id="lot-name-fr"
                  name="name_fr"
                  dir="ltr"
                  required
                  minLength={2}
                  pattern={editing ? undefined : NAME_FR_RULE}
                  defaultValue={editing?.name_fr ?? ''}
                  className="ui-input"
                />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem]">
              <Field label={t.scope.stagePart} hint={t.scope.lotHint}>
                <select id="lot-part" name="stage_part" defaultValue={editing?.stage_part ?? 'finitions'} className="ui-input">
                  {SCOPE_PARTS.map((part) => (
                    <option key={part} value={part}>
                      {t.scope.parts[part]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t.categories.sort} optional={t.common.optional}>
                <input id="lot-sort" name="sort" type="number" dir="ltr" defaultValue={editing?.sort ?? ''} className="ui-input" />
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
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
        </Sheet>
      )}
      {removing && (
        <Sheet
          id={REMOVE_SHEET}
          title={t.lots.removeTitle}
          kicker={nameOf(locale, removing)}
          defaultOpen
          closeHref={base}
          closeLabel={t.v4admin.close}
        >
          <p className="mb-4 text-sm leading-6 text-muted">{t.lots.removeLede}</p>
          <form action={deleteLotAction} className="flex flex-wrap gap-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="id" value={removing.id} />
            <button id="lot-remove-confirm" type="submit" className={btnDanger}>
              {t.common.remove}
            </button>
            <Link href={base} scroll={false} className={btnGhost}>
              {t.common.cancel}
            </Link>
          </form>
        </Sheet>
      )}
    </>
  )
}
