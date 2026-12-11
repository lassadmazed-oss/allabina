import Link from 'next/link'
import { PageHead } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { Banner, Empty, Flash, btnDanger, btnGhost, btnSmall } from '@/components/ui'
import '@/styles/v4/admin-fit.css'
import SelectAll from '@/components/SelectAll'
import { restoreCitizenAction, restorePartnersAction, restoreProjectAction, restoreRequestAction } from '@/lib/actions/corbeille'
import { requireStaff } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { getTrashedPartners, isExample } from '@/lib/partner-trash'
import { redirect } from 'next/navigation'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).trash.title }
}

/**
 * «المحذوفات» (29/11/2026، صاحب المشروع: «نفسخهم نعاود نرجعهم»): الحرفاء والمطالب اللي في السلّة. «رجّع» يرجّعهم كيما
 * كانو؛ «امسح نهائيًا…» يحلّ شاشة فيها كلّ اللي باش يتمسح. النتيجة متاع المسح فوق.
 */
export default async function TrashPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; ref?: string; n?: string; del?: string; kept?: string; invoiced?: string; failed?: string; account?: string; closed?: string }>
}) {
  const { locale: rawLocale } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const x = t.trash
  // الحرفاء والمطالب لمن عندو citizens.delete؛ المشاريع (30/11/2026) لمن عندو projects.delete
  const session = await requireStaff(locale)
  const canClients = session.permissions.has('citizens.delete')
  const canProjects = session.permissions.has('projects.delete')
  // الشركاء (09/12/2026) لمن عندو suppliers.delete
  const canPartners = session.permissions.has('suppliers.delete')
  if (!canClients && !canProjects && !canPartners) redirect(`/${locale}/interdit`)
  const xp = x.partners

  const [{ data: citizenData }, { data: requestData }, { data: projectData }, partners] = await Promise.all([
    sb()
      .from('citizens')
      .select('id, ref, full_name, phone, deleted_at, by:users!citizens_deleted_by_fkey(full_name), housing_requests(id)')
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false }),
    sb()
      .from('housing_requests')
      .select('id, ref, deleted_at, citizen:citizens!inner(id, full_name, deleted_at), by:users!housing_requests_deleted_by_fkey(full_name)')
      .not('deleted_at', 'is', null)
      .is('citizen.deleted_at', null)
      .order('deleted_at', { ascending: false }),
    canProjects
      ? sb()
          .from('projects')
          .select('id, ref, name, deleted_at, trash_status, by:users!projects_deleted_by_fkey(full_name)')
          .not('deleted_at', 'is', null)
          .order('deleted_at', { ascending: false })
      : Promise.resolve({ data: [] }),
    canPartners ? getTrashedPartners() : Promise.resolve([]),
  ])
  const projects = (projectData ?? []) as unknown as { id: string; ref: string; name: string; deleted_at: string; by: { full_name: string } | null }[]
  const citizens = (citizenData ?? []) as unknown as {
    id: string
    ref: string
    full_name: string
    phone: string
    deleted_at: string
    by: { full_name: string } | null
    housing_requests: { id: string }[]
  }[]
  const requests = (requestData ?? []) as unknown as {
    id: string
    ref: string
    deleted_at: string
    citizen: { id: string; full_name: string } | null
    by: { full_name: string } | null
  }[]
  const hidden = (name: string, value: string) => (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name={name} value={value} />
    </>
  )

  return (
    <>
      <PageHead title={x.title} />
      {/* نتيجة «امسح نهائيًا» فوق */}
      {sp.ok === 'purged' ? (
        <div id="trash-purged" className="mb-4">
          <Banner tone="ok">
            <span className="block font-semibold">
              {x.purgedTitle} <span className="num">{ltr(sp.ref ?? '')}</span> · <span className="num">{formatNumber(Number(sp.n ?? 0))}</span> {x.purgedRequests}
            </span>
            {sp.del && (
              <span className="block text-sm">
                {x.purgedProjects} <span className="num">{ltr(sp.del)}</span>
              </span>
            )}
            {sp.kept && (
              <span className="block text-sm">
                {x.keptProjects} <span className="num">{ltr(sp.kept)}</span>
              </span>
            )}
            {sp.account === 'kept' && <span className="block text-sm">{x.accountKept}</span>}
          </Banner>
        </div>
      ) : sp.ok === 'project_purged' ? (
        <div id="trash-purged" className="mb-4">
          <Banner tone="ok">
            <span className="block font-semibold">
              {x.purgedProject} <span className="num">{ltr(sp.ref ?? '')}</span>
            </span>
          </Banner>
        </div>
      ) : sp.ok === 'partners_purged' || sp.err === 'partners_kept' ? (
        <div id="trash-purged" className="mb-4">
          <Banner tone={sp.del ? 'ok' : 'warn'}>
            {sp.del ? (
              <span className="block font-semibold">
                {xp.purged} <span className="num">{ltr(sp.del)}</span>
              </span>
            ) : (
              <span className="block font-semibold">{xp.purgedNone}</span>
            )}
            {sp.kept && (
              <span className="block text-sm">
                {xp.purgedBlocked} <span className="num">{ltr(sp.kept)}</span>
              </span>
            )}
            {sp.invoiced && (
              <span id="trash-invoiced" className="block text-sm">
                {xp.purgedInvoiced} <span className="num">{ltr(sp.invoiced)}</span>
              </span>
            )}
            {sp.failed && (
              <span id="trash-failed" className="block text-sm">
                {xp.purgedFailed} <span className="num">{ltr(sp.failed)}</span>
              </span>
            )}
            {sp.closed && (
              <span className="block text-sm">
                {xp.accountsClosed} <span className="num">{formatNumber(Number(sp.closed))}</span>
              </span>
            )}
          </Banner>
        </div>
      ) : (
        <Flash ok={sp.ok} err={sp.err} t={t} />
      )}

      {/* admin compact (09/12/2026): each part one line with its count, side by side; an empty part stays folded, a full one
          opens with its list in its own box */}
      <div className="ak-folds grid-flow-dense items-start @4xl:grid-cols-3">
        {canPartners && (
          <Part id="trash-partners-part" title={xp.card} n={partners.length}>
            {partners.length === 0 ? (
              <Empty>{x.none}</Empty>
            ) : (
              <Fit min={200} label={xp.card}>
                <div className="mb-2">
                  <SelectAll form="trash-partners" name="ids" label={xp.all} />
                </div>
                <ul className="divide-y divide-line">
                  {partners.map((p) => (
                    <li key={p.id} id={`trash-s-${p.ref}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <label className="flex min-w-0 items-start gap-3">
                        <input type="checkbox" name="ids" value={p.id} form="trash-partners" className="mt-1 size-4" />
                        <span className="min-w-0">
                          <Link href={`/${locale}/admin/fournisseurs/${p.id}`} className="font-bold text-ink hover:underline">
                            {p.company_name}
                          </Link>{' '}
                          <span className="num text-xs text-muted">{ltr(p.ref)}</span>
                          {isExample(p.company_name) ? <span className="ms-2 rounded bg-line px-1.5 text-[11px] text-muted">{xp.example}</span> : null}
                          <span className="block text-xs text-muted">
                            {x.since} <span className="num">{formatDate(p.deleted_at as string)}</span> · {xp.kind[p.account]}
                          </span>
                        </span>
                      </label>
                      <form action={restorePartnersAction}>
                        {hidden('ids', p.id)}
                        <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                          {x.restore}
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              </Fit>
            )}
            <form id="trash-partners" method="get" action={`/${locale}/admin/corbeille/partenaires`} className="mt-4 flex flex-wrap gap-2">
              {partners.length > 0 ? (
                <button id="trash-partners-purge" type="submit" className={`${btnDanger} ${btnSmall}`}>
                  {xp.purgeSelected}
                </button>
              ) : null}
              <Link href={`/${locale}/admin/fournisseurs/supprimer`} className={`${btnGhost} ${btnSmall}`}>
                {xp.pick}
              </Link>
            </form>
          </Part>
        )}

        {canProjects && (
          <Part id="trash-projects" title={x.projects} n={projects.length}>
            {projects.length === 0 ? (
              <Empty>{x.none}</Empty>
            ) : (
              <Fit min={200} label={x.projects}>
                <ul className="divide-y divide-line">
                  {projects.map((p) => (
                    <li key={p.id} id={`trash-p-${p.ref}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <Link href={`/${locale}/admin/projets/${p.id}`} className="font-bold text-ink hover:underline">
                          {p.name}
                        </Link>{' '}
                        <span className="num text-xs text-muted">{ltr(p.ref)}</span>
                        <span className="block text-xs text-muted">
                          {x.since} <span className="num">{formatDate(p.deleted_at)}</span>
                          {p.by ? ` · ${x.by} ${p.by.full_name}` : ''}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <form action={restoreProjectAction}>
                          {hidden('project_id', p.id)}
                          <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                            {x.restore}
                          </button>
                        </form>
                        <Link href={`/${locale}/admin/corbeille/projet/${p.id}`} className={`${btnDanger} ${btnSmall}`}>
                          {x.purge}
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              </Fit>
            )}
          </Part>
        )}

        {canClients && (
        <Part id="trash-clients" title={x.clients} n={citizens.length}>
          {citizens.length === 0 ? (
            <Empty>{x.none}</Empty>
          ) : (
            <Fit min={200} label={x.clients}>
              <ul className="divide-y divide-line">
                {citizens.map((c) => (
                  <li key={c.id} id={`trash-c-${c.ref}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <Link href={`/${locale}/admin/citoyens/${c.id}`} className="font-bold text-ink hover:underline">
                        {c.full_name}
                      </Link>{' '}
                      <span className="num text-xs text-muted">{ltr(`${c.ref} · ${displayPhone(c.phone)}`)}</span>
                      <span className="block text-xs text-muted">
                        {x.since} <span className="num">{formatDate(c.deleted_at)}</span>
                        {c.by ? ` · ${x.by} ${c.by.full_name}` : ''} · {x.requestsCount} <span className="num">{formatNumber(c.housing_requests.length)}</span>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <form action={restoreCitizenAction}>
                        {hidden('citizen_id', c.id)}
                        <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                          {x.restore}
                        </button>
                      </form>
                      <Link href={`/${locale}/admin/corbeille/${c.id}`} className={`${btnDanger} ${btnSmall}`}>
                        {x.purge}
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </Fit>
          )}
        </Part>
        )}

        {canClients && (
        <Part id="trash-requests" title={x.requests} n={requests.length}>
          {requests.length === 0 ? (
            <Empty>{x.none}</Empty>
          ) : (
            <Fit min={200} label={x.requests}>
              <ul className="divide-y divide-line">
                {requests.map((r) => (
                  <li key={r.id} id={`trash-r-${r.ref}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <Link href={`/${locale}/admin/demandes/${r.id}`} className="num font-bold text-ink hover:underline">
                        {ltr(r.ref)}
                      </Link>{' '}
                      <span className="text-sm">{r.citizen?.full_name ?? ''}</span>
                      <span className="block text-xs text-muted">
                        {x.since} <span className="num">{formatDate(r.deleted_at)}</span>
                        {r.by ? ` · ${x.by} ${r.by.full_name}` : ''}
                      </span>
                    </div>
                    <form action={restoreRequestAction}>
                      {hidden('request_id', r.id)}
                      <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                        {x.restore}
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </Fit>
          )}
        </Part>
        )}
      </div>
    </>
  )
}

/** one part of the bin: a line with its count; open when it holds something */
function Part({ id, title, n, children }: { id: string; title: string; n: number; children: React.ReactNode }) {
  return (
    <details id={id} className="ak-fold open:col-span-full" open={n > 0}>
      <summary>
        {title} (<span className="num">{formatNumber(n)}</span>)
      </summary>
      <div>{children}</div>
    </details>
  )
}
