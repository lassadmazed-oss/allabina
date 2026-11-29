import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Card, PageHeader, btnDanger, btnGhost } from '@/components/ui'
import { trashRequestAction } from '@/lib/actions/corbeille'
import { requireStaff } from '@/lib/auth'
import { ltr } from '@/lib/format'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).trash.confirmRequestTitle }
}

/** «احذف المطلب» — شاشة التأكيد قبل السلّة (29/11/2026) */
export default async function TrashRequestPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const t = getDict(locale)
  const x = t.trash
  await requireStaff(locale, 'citizens.delete')
  if (!isUuid(id)) notFound()
  const { data: r } = await sb().from('housing_requests').select('id, ref, citizens(full_name)').eq('id', id).maybeSingle()
  if (!r) notFound()
  const citizen = r.citizens as unknown as { full_name: string } | null

  return (
    <>
      <PageHeader title={x.confirmRequestTitle} lede={x.confirmRequestLede} />
      <Card>
        <p className="text-sm">
          <span className="num font-bold">{ltr(r.ref)}</span> · {citizen?.full_name ?? '—'}
        </p>
        <form action={trashRequestAction} className="mt-5 flex flex-wrap gap-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="request_id" value={r.id} />
          <button id="trash-confirm" type="submit" className={btnDanger}>
            {x.toTrash}
          </button>
          <Link href={`/${locale}/admin/demandes/${id}`} className={btnGhost}>
            {x.cancel}
          </Link>
        </form>
      </Card>
    </>
  )
}
