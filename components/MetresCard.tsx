import Link from 'next/link'
import { ProjectDocuments } from '@/components/gestion'
import { Card, Empty, Field, Pill, btnPrimary, inputCls, tdCls, thCls } from '@/components/ui'
import { createMetreAction } from '@/lib/actions/metres'
import { formatDate, formatQuantity, ltr } from '@/lib/format'
import { getProjectDocuments } from '@/lib/gestion'
import type { Dict, Locale } from '@/lib/i18n'
import { getProjectMetres } from '@/lib/metre-queries'
import { METRE_KINDS } from '@/lib/metres'

export const METRE_TONE = { draft: 'gold', validated: 'green', archived: 'gray' } as const

/**
 * بطاقة «الميتري (من البلان)» في صفحة المشروع: بلانات المشروع (وثائقه من نوع «بلان»)، ميترياته،
 * وفتح ميتري جديد — المرحلة الأولى من «البروسيس متاع البلان للديفي» (20/11/2026).
 */
export default async function MetresCard({
  projectId,
  locale,
  t,
  canManage,
  canUpload,
}: {
  projectId: string
  locale: Locale
  t: Dict
  canManage: boolean
  canUpload: boolean
}) {
  const m = t.metres
  const [metres, docs] = await Promise.all([getProjectMetres(projectId), getProjectDocuments({ project_id: projectId })])
  const plans = docs.filter((d) => d.kind === 'plan')
  const back = `/${locale}/admin/projets/${projectId}#metres`

  return (
    <section id="metres" className="mt-5 scroll-mt-4">
      <Card title={m.cardTitle} hint={m.cardHint}>
        {metres.length === 0 ? (
          <Empty>{m.none}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className={thCls}>{m.code}</th>
                  <th className={thCls}>{m.titleLabel}</th>
                  <th className={thCls}>{m.kind}</th>
                  <th className={thCls}>{t.common.status}</th>
                  <th className={thCls}>{m.lines}</th>
                  <th className={thCls}>{t.common.date}</th>
                </tr>
              </thead>
              <tbody>
                {metres.map((x) => (
                  <tr key={x.id}>
                    <td className={tdCls}>
                      <Link href={`/${locale}/admin/metres/${x.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                        {ltr(x.ref)}
                      </Link>
                    </td>
                    <td className={tdCls}>{x.title}</td>
                    <td className={tdCls}>{(m.kinds as Record<string, string>)[x.kind] ?? x.kind}</td>
                    <td className={tdCls}>
                      <Pill tone={METRE_TONE[x.status as keyof typeof METRE_TONE] ?? 'gray'}>{(m.statuses as Record<string, string>)[x.status] ?? x.status}</Pill>
                    </td>
                    <td className={`${tdCls} num`}>{formatQuantity(x.lines)}</td>
                    <td className={`${tdCls} text-xs text-muted`}>{formatDate(x.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <h4 className="mt-5 mb-2 text-sm font-bold text-ink-soft">{m.plans}</h4>
        {plans.length === 0 && !canUpload ? (
          <Empty>{m.noPlans}</Empty>
        ) : (
          <ProjectDocuments docs={plans} locale={locale} t={t} canAdd={canUpload} projectId={projectId} back={back} kinds={['plan']} />
        )}

        {canManage && (
          <form action={createMetreAction} className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 @2xl:grid-cols-[1fr_10rem_14rem_auto] lg:items-end">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="project_id" value={projectId} />
            <Field label={m.titleLabel}>
              <input id="metre-title" name="title" required minLength={2} maxLength={160} placeholder={m.titlePlaceholder} className={inputCls} />
            </Field>
            <Field label={m.kind}>
              <select id="metre-kind" name="kind" defaultValue="approximatif" className={inputCls}>
                {METRE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {m.kinds[k]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={m.plan}>
              <select id="metre-plan" name="plan_document_id" defaultValue={plans[0]?.id ?? ''} className={inputCls}>
                <option value="">{m.noPlan}</option>
                {plans.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </Field>
            <button type="submit" className={btnPrimary}>
              {m.create}
            </button>
          </form>
        )}
      </Card>
    </section>
  )
}
