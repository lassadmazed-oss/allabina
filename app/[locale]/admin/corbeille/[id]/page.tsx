import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Banner, Card, PageHeader, btnDanger, btnGhost } from '@/components/ui'
import { purgeCitizenAction } from '@/lib/actions/corbeille'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { displayPhone } from '@/lib/citizens'
import { formatNumber, ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).trash.purgeTitle }
}

/**
 * «امسح نهائيًا» — شاشة فيها كلّ اللي باش يتمسح قبل الزرّ (29/11/2026): المطالب، المشاريع اللي تتمسح واللي تقعد (فيها
 * حضيرة)، العروض والديفيات، وحساب الدخول. الحريف لازم يكون في السلّة.
 */
export default async function PurgeCitizenPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const x = t.trash
  // السرعة (11/12/2026، Agent 1): الحريف ومطالبو يتقراو مع بعضهم، قبل الجلسة؛ والباقي (المشاريع، الشركاء فيها، العروض، والنشاط
  // في الحضيرة) يبدا كيف توصل المطالب — كانت خمسة رحلات وحدة ورا وحدة. نفس الفحوص بنفس الترتيب، والرقم الغالط ما يقرا شيء.
  // project_has_site_activity تقرا برك (stable)؛ تتحسب لكلّ مشروع ويتستعمل منها كان متاع المشاريع اللي متاعو وحدو، كيما قبل
  const valid = isUuid(id)
  const citizenRead = started(
    valid ? Promise.resolve(sb().from('citizens').select('id, ref, full_name, phone, user_id, deleted_at').eq('id', id).maybeSingle()) : Promise.resolve(null),
  )
  const requestsRead = started(
    valid
      ? Promise.resolve(sb().from('housing_requests').select('id, ref, project_id').eq('citizen_id', id).order('created_at')).then(
          ({ data }) => (data ?? []) as { id: string; ref: string; project_id: string | null }[],
        )
      : Promise.resolve([]),
  )
  const restRead = started(
    requestsRead.then((requests) => {
      const projectIds = [...new Set(requests.map((r) => r.project_id).filter((p): p is string => !!p))]
      // نفس قاعدة purge_citizen: مشروع مربوط بحريف آخر يقعد؛ مشروع فيه حضيرة يقعد
      return Promise.all([
        projectIds.length ? sb().from('housing_requests').select('project_id').in('project_id', projectIds).neq('citizen_id', id) : Promise.resolve({ data: [] }),
        projectIds.length ? sb().from('projects').select('id, ref, name').in('id', projectIds) : Promise.resolve({ data: [] }),
        requests.length ? sb().from('client_offers').select('id', { count: 'exact', head: true }).in('request_id', requests.map((r) => r.id)) : Promise.resolve({ count: 0 }),
        Promise.all(
          projectIds.map(async (p) => [p, ((await sb().rpc('project_has_site_activity', { p_project: p })).data as boolean | null) === true] as const),
        ).then((pairs) => new Map(pairs)),
      ])
    }),
  )
  await requireStaff(locale, 'citizens.delete')
  if (!valid) notFound()

  const { data: c } = (await citizenRead)!
  if (!c || !c.deleted_at) notFound()
  const [requests, [{ data: others }, { data: projectData }, { count: offers }, activeOf]] = await Promise.all([requestsRead, restRead])

  const shared = new Set(((others ?? []) as { project_id: string }[]).map((o) => o.project_id))
  const projects = (projectData ?? []) as { id: string; ref: string; name: string }[]
  const own = projects.filter((p) => !shared.has(p.id))
  const activity = own.map((p) => activeOf.get(p.id) === true)
  const toDelete = own.filter((_, i) => !activity[i])
  const kept = [...own.filter((_, i) => activity[i]), ...projects.filter((p) => shared.has(p.id))]
  const back = `/${locale}/admin/corbeille`

  return (
    <>
      <PageHeader title={x.purgeTitle} lede={x.purgeLede} />
      {sp.err && (
        <div className="mb-4">
          <Banner tone="bad">{(t.err as Record<string, string>)[sp.err] ?? t.err.generic}</Banner>
        </div>
      )}
      <Card>
        <dl className="grid gap-4 text-sm">
          <div>
            <dt className="text-xs text-muted">{x.client}</dt>
            <dd className="font-bold">
              {c.full_name} <span className="num text-xs text-muted">{ltr(`${c.ref} · ${displayPhone(c.phone)}`)}</span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{x.purgeRequests}</dt>
            <dd id="purge-requests" className="num font-semibold">
              {requests.length > 0 ? ltr(requests.map((r) => r.ref).join(' · ')) : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{x.purgeOffers}</dt>
            <dd className="num font-semibold">{formatNumber(offers ?? 0)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{x.purgeProjectsDeleted}</dt>
            <dd id="purge-projects" className="font-semibold">
              {toDelete.length > 0 ? toDelete.map((p) => `${p.name} (${p.ref})`).join(' · ') : '—'}
            </dd>
          </div>
          {kept.length > 0 && (
            <div>
              <dt className="text-xs text-muted">{x.purgeProjectsKept}</dt>
              <dd id="purge-kept" className="font-semibold">
                {kept.map((p) => `${p.name} (${p.ref})`).join(' · ')}
              </dd>
            </div>
          )}
        </dl>
        <ul className="mt-4 list-disc ps-5 text-xs leading-6 text-muted">
          {c.user_id && <li>{x.purgeAccount}</li>}
          <li>{x.purgeAudit}</li>
        </ul>
        <div className="mt-4">
          <Banner tone="bad">{x.purgeWarning}</Banner>
        </div>
        <form action={purgeCitizenAction} className="mt-5 flex flex-wrap gap-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="citizen_id" value={c.id} />
          <input type="hidden" name="confirm" value="yes" />
          <button id="purge-confirm" type="submit" className={btnDanger}>
            {x.purgeConfirm}
          </button>
          <Link href={back} className={btnGhost}>
            {x.cancel}
          </Link>
        </form>
      </Card>
    </>
  )
}
