import Link from 'next/link'
import Icon from '@/components/Icon'
import { Card, btnGhost, btnSmall } from '@/components/ui'
import { displayPhone } from '@/lib/citizens'
import { ltr } from '@/lib/format'
import { nameOf, type Dict, type Locale } from '@/lib/i18n'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'

/**
 * C4 «حسابي» (07/12/2026، «استوديو التصميم»): بطاقة المعطيات الشخصية — الاسم، الهاتف، البريد، والولاية — وزرّ
 * «بدّل معطياتي» (/profil)، و«فضاء شركتي» ولّا «افتح شركتك». تُقرأ بمعرّف ملفّ صاحب الجلسة.
 */
export default async function AccountCard({ citizenId, supplierId, locale, t }: { citizenId: string; supplierId: string | null; locale: Locale; t: Dict }) {
  const d = t.clientSpace
  const [{ data: me }, governorates] = await Promise.all([sb().from('citizens').select('full_name, phone, email, governorate_code').eq('id', citizenId).maybeSingle(), getGovernorates()])
  const phone = (me?.phone as string | null | undefined) ?? null
  const gov = governorates.find((g) => g.code === me?.governorate_code)
  const rows: { id: string; label: string; value: React.ReactNode }[] = [
    { id: 'name', label: d.accountName, value: (me?.full_name as string | undefined) || '—' },
    { id: 'phone', label: d.accountPhone, value: phone ? <span className="num">{ltr(`+216 ${displayPhone(phone)}`)}</span> : '—' },
    { id: 'email', label: d.accountEmail, value: me?.email ? <span dir="ltr">{me.email as string}</span> : '—' },
    { id: 'gov', label: d.accountGov, value: gov ? nameOf(locale, gov) : '—' },
  ]
  const c = t.spaceCards
  return (
    <Card title={d.accountTitle} className="mt-6">
      <dl id="client-account" className="grid gap-3 sm:grid-cols-2">
        {rows.map((r) => (
          <div key={r.id} data-field={r.id} className="rounded-xl bg-canvas px-3 py-2">
            <dt className="text-xs text-muted">{r.label}</dt>
            <dd className="font-semibold break-words text-ink">{r.value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link id="client-account-edit" href={`/${locale}/citoyen/profil`} className={`${btnGhost} ${btnSmall}`}>
          <Icon name="user" className="size-4" />
          {d.editAccount}
        </Link>
        <Link id="client-account-company" href={supplierId ? `/${locale}/fournisseur` : `/${locale}/pro`} className={`${btnGhost} ${btnSmall}`}>
          <Icon name="store" className="size-4" />
          {supplierId ? c.myCompany.title : c.openCompany.title}
        </Link>
      </div>
    </Card>
  )
}
