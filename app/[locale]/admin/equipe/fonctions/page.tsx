import KeepAnswers from '@/components/KeepAnswers'
import { Btn, Empty, Field, FormGrid, MoreItem, PageHead, Pill, Section, Sheet, Submit } from '@/components/admin/kit'
import KeepFold from '@/components/admin/kit/KeepFold'
import FariqNotice from '@/components/admin/fariq/FariqNotice'
import PositionCard from '@/components/admin/fariq/PositionCard'
import { saveDepartmentAction, savePositionAction } from '@/lib/actions/fariq'
import { requireStaff } from '@/lib/auth'
import { FARIQ_LIMITS, coversDay } from '@/lib/fariq'
import { getStaffBoard, type Position } from '@/lib/fariq-queries'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { toLocale } from '@/lib/i18n'
import { fariqDict } from '@/lib/i18n/fariq'
import { primeDict } from '@/lib/i18n/prime'
import { primeRoles } from '@/lib/prime'
import { getPrimeBoard } from '@/lib/prime-queries'
import { tunisToday } from '@/lib/sites'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: fariqDict(toLocale((await params).locale)).positionsTitle }
}

/**
 * «المناصب والأقسام» — بطاقة كلّ منصب (القسم، لمن يرجع بالنظر، المهام، المهارات، الخبرة، معايير التقييم) والأقسام.
 * «فريق اللّبنة» المرحلة الأولى (10/12/2026). كلّ بطاقة مطويّة تحت سطرها؛ «منصب جديد» في ورقة.
 */
export default async function StaffPositionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; open?: string; edit?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const d = fariqDict(locale)
  const session = await requireStaff(locale, 'staff.read')
  const canManage = session.permissions.has('staff.manage')
  const [{ positions, departments, assignments }, { rules }] = await Promise.all([getStaffBoard(), getPrimeBoard()])
  const pd = primeDict(locale)
  // «دور البريم»: نفس أسماء الأدوار في «قواعد البريم»
  const primeRoleNames = primeRoles(rules).map((r) => r.ar)

  const list = `/${locale}/admin/equipe`
  const path = `${list}/fonctions`
  const today = tunisToday()
  const deptById = new Map(departments.map((x) => [x.id, x]))
  const posById = new Map(positions.map((p) => [p.id, p]))
  const title = (p: { title_ar: string; title_fr: string | null } | undefined) => (p ? (locale === 'fr' && p.title_fr) || p.title_ar : '—')
  const deptName = (id: string | null) => {
    const x = id ? deptById.get(id) : undefined
    return x ? (locale === 'fr' && x.name_fr) || x.name_ar : d.noDepartment
  }
  const people = new Map<string, number>()
  for (const a of assignments) if (coversDay(a, today)) people.set(a.position_id, (people.get(a.position_id) ?? 0) + 1)
  const editing = sp.edit && isUuid(sp.edit) ? sp.edit : null
  const refusedNew = sp.open === 'new-position' && !!sp.err
  const refusedDept = sp.open === 'new-department' && !!sp.err

  const positionForm = (p: Position | null, formId: string) => (
    <form id={formId} action={savePositionAction}>
      <input type="hidden" name="locale" value={locale} />
      {p ? <input type="hidden" name="id" value={p.id} /> : null}
      <KeepAnswers formId={formId} screen={`${path}#${p ? `pos-${p.id}` : 'new-position'}`} />
      <FormGrid>
        <Field label={d.titleAr} required={d.required}>
          <input name="title_ar" required minLength={2} maxLength={FARIQ_LIMITS.title} dir="auto" defaultValue={p?.title_ar ?? ''} className="ui-input" />
        </Field>
        <Field label={d.titleFr} optional={d.optional}>
          <input name="title_fr" maxLength={FARIQ_LIMITS.title} dir="ltr" defaultValue={p?.title_fr ?? ''} className="ui-input" />
        </Field>
        <Field label={d.department} optional={d.optional}>
          <select name="department_id" defaultValue={p?.department_id ?? ''} className="ui-input">
            <option value="">{d.departmentNone}</option>
            {departments
              .filter((x) => x.active || x.id === p?.department_id)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {(locale === 'fr' && x.name_fr) || x.name_ar}
                </option>
              ))}
          </select>
        </Field>
        <Field label={d.reportsTo} optional={d.optional}>
          <select name="reports_to" defaultValue={p?.reports_to ?? ''} className="ui-input">
            <option value="">{d.reportsToNone}</option>
            {positions
              .filter((x) => x.id !== p?.id && (x.active || x.id === p?.reports_to))
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {title(x)}
                </option>
              ))}
          </select>
        </Field>
        <Field label={pd.primeRole} hint={pd.primeRoleHint} optional={d.optional}>
          <input name="prime_role" list="prime-roles" maxLength={80} dir="auto" defaultValue={p?.prime_role ?? ''} className="ui-input" />
        </Field>
        <Field label={d.experienceField} optional={d.optional}>
          <input name="experience_years" type="number" inputMode="numeric" min={0} max={FARIQ_LIMITS.experience} step={1} defaultValue={p?.experience_years ?? ''} className="ui-input num" />
        </Field>
        {p ? (
          <Field label={d.activeField} hint={d.activeHint}>
            <label className="flex min-h-10 items-center gap-2 text-sm">
              <input type="checkbox" name="active" defaultChecked={p.active} className="size-5 accent-[#12313c]" />
              {d.activeField}
            </label>
          </Field>
        ) : null}
        <Field label={d.dutiesField} optional={d.optional} wide>
          <textarea name="duties" rows={4} maxLength={FARIQ_LIMITS.duties} dir="auto" defaultValue={p?.duties ?? ''} className="ui-input" />
        </Field>
        <Field label={d.skillsField} optional={d.optional} wide>
          <textarea name="skills" rows={3} maxLength={FARIQ_LIMITS.skills} dir="auto" defaultValue={p?.skills ?? ''} className="ui-input" />
        </Field>
        <Field label={d.criteriaField} optional={d.optional} wide>
          <textarea name="criteria" rows={3} maxLength={FARIQ_LIMITS.criteria} dir="auto" defaultValue={p?.criteria ?? ''} className="ui-input" />
        </Field>
      </FormGrid>
    </form>
  )

  return (
    <>
      <PageHead
        back={{ href: list, label: d.back }}
        title={d.positionsTitle}
        sub={d.positionsSub}
        action={
          canManage ? (
            <Btn sheet="new-position" kind="gold" ai="blueprint">
              {d.newPosition}
            </Btn>
          ) : undefined
        }
        more={
          canManage ? (
            <>
              <MoreItem href={`${path}?open=new-department`} ai="factory" label={d.newDepartment} />
              <MoreItem href={`${list}/organigramme`} ai="roadmap" label={d.orgLink} hint={d.orgHint} />
            </>
          ) : undefined
        }
        moreLabel={d.more}
        closeLabel={d.close}
      />
      {!refusedNew && !refusedDept && <FariqNotice ok={sp.ok} err={sp.err} d={d} />}
      <KeepFold />

      {positions.length === 0 ? (
        <Empty
          ai="blueprint"
          title={d.positionsEmpty}
          action={
            canManage ? (
              <Btn sheet="new-position" kind="gold">
                {d.newPosition}
              </Btn>
            ) : undefined
          }
        />
      ) : (
        <ul id="positions" className="grid gap-2 @3xl:grid-cols-2">
          {positions.map((p) => {
            const n = people.get(p.id) ?? 0
            return (
              <li key={p.id} id={`pos-${p.id}`} className="scroll-mt-2 rounded-xl border border-line bg-surface px-3 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 font-semibold text-ink">
                    <bdi>{title(p)}</bdi> <span className="num text-xs font-normal text-muted">{ltr(p.ref)}</span>
                    <span className="block text-xs font-normal text-ink-soft">
                      {deptName(p.department_id)}
                      {p.reports_to ? (
                        <>
                          {' · '}
                          {d.reportsTo} <bdi>{title(posById.get(p.reports_to))}</bdi>
                        </>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-xs font-normal text-muted">
                      {pd.primeRole}: <bdi className="font-semibold text-ink-soft">{p.prime_role ?? pd.noRole}</bdi>
                    </span>
                  </p>
                  <span className="shrink-0 text-end">
                    {p.active ? (
                      <Pill tone={n > 0 ? 'ok' : 'dim'}>
                        <span className="num">{ltr(String(n))}</span> {d.people}
                      </Pill>
                    ) : (
                      <Pill tone="dim">{d.inactive}</Pill>
                    )}
                  </span>
                </div>
                <details className="mt-1.5 text-sm" open={editing === p.id}>
                  <summary className="cursor-pointer text-xs font-semibold text-muted">{canManage ? d.editPosition : d.card}</summary>
                  <div className="mt-2">
                    {editing === p.id && sp.err ? <FariqNotice err={sp.err} d={d} /> : null}
                    {canManage ? (
                      <>
                        {positionForm(p, `pos-form-${p.id}`)}
                        <div className="mt-2">
                          <Submit form={`pos-form-${p.id}`} kind="primary" size="sm" pending={d.saving}>
                            {d.save}
                          </Submit>
                        </div>
                      </>
                    ) : (
                      <PositionCard locale={locale} position={p} reportsTo={p.reports_to ? title(posById.get(p.reports_to)) : null} d={d} />
                    )}
                  </div>
                </details>
              </li>
            )
          })}
        </ul>
      )}

      <datalist id="prime-roles">
        {primeRoleNames.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>

      <Section title={d.departments} id="departments">
        {departments.length === 0 ? (
          <p className="text-sm text-muted">{d.departmentsEmpty}</p>
        ) : (
          <ul className="grid gap-2 @3xl:grid-cols-3">
            {departments.map((x) => (
              <li key={x.id} className="rounded-xl border border-line bg-surface px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink">
                    <bdi>{(locale === 'fr' && x.name_fr) || x.name_ar}</bdi>
                  </span>
                  {!x.active ? <Pill tone="dim">{d.inactive}</Pill> : null}
                </div>
                {canManage ? (
                  <details className="mt-1 text-sm">
                    <summary className="cursor-pointer text-xs font-semibold text-muted">{d.editDepartment}</summary>
                    <form action={saveDepartmentAction} className="mt-2 grid gap-2">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={x.id} />
                      <Field label={d.nameAr} required={d.required}>
                        <input name="name_ar" required minLength={2} maxLength={FARIQ_LIMITS.department} dir="auto" defaultValue={x.name_ar} className="ui-input" />
                      </Field>
                      <Field label={d.nameFr} optional={d.optional}>
                        <input name="name_fr" maxLength={FARIQ_LIMITS.department} dir="ltr" defaultValue={x.name_fr ?? ''} className="ui-input" />
                      </Field>
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" name="active" defaultChecked={x.active} className="size-5 accent-[#12313c]" />
                        {d.departmentActive}
                      </label>
                      <div>
                        <Submit kind="primary" size="sm" pending={d.saving}>
                          {d.save}
                        </Submit>
                      </div>
                    </form>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Section>

      {canManage && (
        <Sheet
          id="new-position"
          title={d.newPosition}
          closeLabel={d.close}
          size="wide"
          defaultOpen={refusedNew}
          closeHref={path}
          notice={refusedNew ? <FariqNotice err={sp.err} d={d} /> : undefined}
          footer={
            <Submit form="new-position-form" kind="gold" pending={d.saving}>
              {d.save}
            </Submit>
          }
        >
          {positionForm(null, 'new-position-form')}
        </Sheet>
      )}
      {canManage && (
        <Sheet
          id="new-department"
          title={d.newDepartment}
          closeLabel={d.close}
          defaultOpen={sp.open === 'new-department'}
          closeHref={path}
          notice={refusedDept ? <FariqNotice err={sp.err} d={d} /> : undefined}
          footer={
            <Submit form="new-department-form" kind="gold" pending={d.saving}>
              {d.save}
            </Submit>
          }
        >
          <form id="new-department-form" action={saveDepartmentAction}>
            <input type="hidden" name="locale" value={locale} />
            <FormGrid>
              <Field label={d.nameAr} required={d.required}>
                <input name="name_ar" required minLength={2} maxLength={FARIQ_LIMITS.department} dir="auto" className="ui-input" data-ak-autofocus />
              </Field>
              <Field label={d.nameFr} optional={d.optional}>
                <input name="name_fr" maxLength={FARIQ_LIMITS.department} dir="ltr" className="ui-input" />
              </Field>
            </FormGrid>
          </form>
        </Sheet>
      )}
    </>
  )
}
