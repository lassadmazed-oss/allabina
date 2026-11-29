import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Card, Field, Flash, btnGhost, btnPrimary, inputCls } from '@/components/ui'
import { importMetreAction, saveMetreAction, uploadMetreAction } from '@/lib/actions/metres'
import { requireStaff } from '@/lib/auth'
import { ltr } from '@/lib/format'
import { isUuid, withFlash } from '@/lib/form'
import { getProjectDocuments } from '@/lib/gestion'
import { getDict, toLocale } from '@/lib/i18n'
import { loadMetre } from '@/lib/metre-queries'
import { METRE_FILE_ACCEPT, METRE_KINDS, METRE_LIMITS } from '@/lib/metres'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).metres.table.importQty }
}

/**
 * «استورد الكمّيات» — شاشة وحدها (29/11/2026: «حضّر الديفي» يقعد كيما الماكيت، وكلّ زرّ يحلّ شاشة): البلان اللي يخدم
 * عليه التقني، اللصق من جدول الميتري، ومعطيات الميتري. النتيجة ترجع فوق الجدول.
 */
export default async function MetreImportPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ err?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const m = t.metres
  const b = m.table
  await requireStaff(locale, 'estimates.metre')
  if (!isUuid(id)) notFound()

  const loaded = await loadMetre(id)
  if (!loaded) notFound()
  const { metre, project } = loaded
  const table = `/${locale}/admin/metres/${metre.id}`
  if (metre.status !== 'draft') redirect(withFlash(table, 'err', 'metre_frozen'))

  const docs = await getProjectDocuments({ project_id: project.id })
  const plans = docs.filter((d) => d.kind === 'plan')
  const plan = plans.find((d) => d.id === metre.plan_document_id)

  return (
    <>
      <nav aria-label={b.importQty} className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <Link href={`/${locale}/admin/projets`} className="hover:text-brand hover:underline">
          {b.crumbProjects}
        </Link>
        <span aria-hidden>‹</span>
        <Link href={`/${locale}/admin/projets/${project.id}?tab=etude#metres`} className="hover:text-brand hover:underline">
          {b.crumbProject}
        </Link>
        <span aria-hidden>‹</span>
        <Link href={table} className="hover:text-brand hover:underline">
          {b.crumbDevis}
        </Link>
        <span aria-hidden>‹</span>
        <span className="text-ink-soft">{b.importQty}</span>
      </nav>
      <header className="mb-5">
        <h1 className="display text-3xl font-extrabold text-ink">{b.importQty}</h1>
        <p className="mt-1 text-sm text-muted">
          {b.importLede} <span className="num ms-2 text-xs">{ltr(`${project.ref} · ${metre.ref}`)}</span>
        </p>
      </header>
      <Flash err={sp.err} t={t} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="grid gap-5">
        {/* ── هبّط ملفّ الكمّيات (29/11/2026): نزّل الجدول، عمّرو في Excel، هبّطو ── */}
        <Card title={b.uploadTitle} hint={b.uploadHint}>
          <a id="import-template" href={`/${locale}/admin/metres/${metre.id}/modele`} download className={`${btnGhost} mb-4`}>
            {b.downloadTemplate}
          </a>
          <form action={uploadMetreAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="metre_id" value={metre.id} />
            <Field label={b.uploadFile}>
              <input id="import-file" name="file" type="file" required accept={METRE_FILE_ACCEPT} className="ui-input" />
            </Field>
            <div>
              <button id="import-upload" type="submit" className={btnPrimary}>
                {b.uploadSend}
              </button>
            </div>
          </form>
        </Card>

        {/* ── اللصق من جدول ── */}
        <Card title={b.pasteOr} hint={m.importHint}>
          <form action={importMetreAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="metre_id" value={metre.id} />
            <textarea
              id="import-paste"
              name="paste"
              required
              rows={10}
              dir="ltr"
              placeholder={'1.1\t136,16\t8,60 × 14,50\tmesuré\n3.6\t137,70\tpièce par pièce\testimé'}
              className={`${inputCls} num font-mono text-xs`}
            />
            <div className="flex flex-wrap gap-2">
              <button id="import-send" type="submit" className={btnGhost}>
                {m.import}
              </button>
              <Link href={table} className={btnGhost}>
                {b.backToTable}
              </Link>
            </div>
          </form>
        </Card>
        </div>

        {/* ── البلان ومعطيات الميتري ── */}
        <Card title={m.plan}>
          {plan ? (
            <a href={`/api/files/project/${plan.id}`} target="_blank" rel="noopener" className="font-semibold text-brand underline-offset-4 hover:underline">
              {plan.title}
            </a>
          ) : (
            <p className="text-sm text-muted">{plans.length === 0 ? m.noPlans : m.noPlan}</p>
          )}
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-semibold text-brand">{m.settings}</summary>
            <form action={saveMetreAction} className="mt-3 grid gap-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="metre_id" value={metre.id} />
              <Field label={m.titleLabel}>
                <input id="m-title" name="title" required minLength={2} maxLength={METRE_LIMITS.title} defaultValue={metre.title} className="ui-input" />
              </Field>
              <Field label={m.kind} hint={m.kindHints[metre.kind as keyof typeof m.kindHints]}>
                <select id="m-kind" name="kind" defaultValue={metre.kind} className="ui-input">
                  {METRE_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {m.kinds[k]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={m.plan}>
                <select id="m-plan" name="plan_document_id" defaultValue={metre.plan_document_id ?? ''} className="ui-input">
                  <option value="">{m.noPlan}</option>
                  {plans.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={m.notes} optional={t.common.optional}>
                <input id="m-notes" name="notes" maxLength={METRE_LIMITS.notes} defaultValue={metre.notes ?? ''} className="ui-input" />
              </Field>
              <div>
                <button type="submit" className={btnGhost}>
                  {t.common.save}
                </button>
              </div>
            </form>
          </details>
        </Card>
      </div>
    </>
  )
}
