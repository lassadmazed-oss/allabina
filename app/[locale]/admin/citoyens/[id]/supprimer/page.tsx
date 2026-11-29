import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Card, PageHeader, btnDanger, btnGhost } from '@/components/ui'
import { trashCitizenAction } from '@/lib/actions/corbeille'
import { requireStaff } from '@/lib/auth'
import { displayPhone } from '@/lib/citizens'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).trash.confirmClientTitle }
}

/** «احذف الحريف» — شاشة التأكيد قبل السلّة (29/11/2026): شكون، وقدّاش من مطلب يتخبّى معاه */
export default async function TrashCitizenPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const x = t.trash
  await requireStaff(locale, 'citizens.delete')
  if (!isUuid(id)) notFound()
  const [{ data: c }, { data: requests }] = await Promise.all([
    sb().from('citizens').select('id, ref, full_name, phone, deleted_at').eq('id', id).maybeSingle(),
    sb().from('housing_requests').select('ref').eq('citizen_id', id).is('deleted_at', null).order('created_at'),
  ])
  if (!c) notFound()
  const back = `/${locale}/admin/citoyens/${id}`
  const refs = ((requests ?? []) as { ref: string }[]).map((r) => r.ref)

  return (
    <>
      <PageHeader title={x.confirmClientTitle} lede={x.confirmClientLede} />
      <Card>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted">{t.trash.client}</dt>
            <dd className="font-bold">
              {c.full_name} <span className="num text-xs text-muted">{ltr(`${c.ref} · ${displayPhone(c.phone)}`)}</span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{x.requestsWith}</dt>
            <dd id="trash-requests" className="num font-semibold">
              {refs.length > 0 ? ltr(refs.join(' · ')) : '—'}
            </dd>
          </div>
        </dl>
        <form action={trashCitizenAction} className="mt-5 flex flex-wrap gap-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="citizen_id" value={c.id} />
          <button id="trash-confirm" type="submit" className={btnDanger}>
            {x.toTrash}
          </button>
          <Link href={back} className={btnGhost}>
            {x.cancel}
          </Link>
        </form>
      </Card>
    </>
  )
}
