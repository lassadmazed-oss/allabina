import Link from 'next/link'
import { redirect } from 'next/navigation'
import Icon from '@/components/Icon'
import { SpaceIcon } from '@/components/SpaceIcon'
import { Empty, PageHeader, btnGold, btnSmall } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { getDict, toLocale } from '@/lib/i18n'
import { allowedTaches } from '@/lib/tache'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).tache.hubTitle }
}

/**
 * مدخل فضاء المهمّة الواحدة:
 * إن كان للموظّف مهمّة واحدة فقط → يتحوّل مباشرةً إلى شاشتها بلا خطوة وسطى.
 * وإن كان لديه أكثر من مهمّة (أو للمدير) → يرى بطاقات مهامه المخصّصة فقط.
 */
export default async function TacheHubPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const session = await requireStaff(locale)
  const allowed = allowedTaches(session.permissions)

  if (allowed.length === 1) {
    redirect(`/${locale}/tache/${allowed[0]!.key}`)
  }

  const tc = t.tache

  return (
    <>
      <PageHeader title={tc.hubTitle} lede={tc.hubLede} />

      {allowed.length === 0 ? (
        <Empty>{tc.noTasks}</Empty>
      ) : (
        <ul id="tache-hub-cards" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {allowed.map((item, idx) => {
            const copy = tc.cards[item.key]
            return (
              <li key={item.key}>
                <Link
                  href={`/${locale}/tache/${item.key}`}
                  // لغة التصميم (الدفعة 5): بطاقة بيضاء 22px، الأيقونة ثلاثية الأبعاد على قرص، الأولى بإطار أصفر
                  className={`group flex h-full flex-col justify-between gap-4 rounded-[22px] border bg-surface p-5 shadow-[0_1px_2px_rgb(20_23_26/0.04),0_18px_40px_-30px_rgb(20_23_26/0.32)] transition hover:-translate-y-0.5 hover:border-ink ${
                    idx === 0 ? 'border-gold-light ring-1 ring-gold-light/40' : 'border-line'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`grid size-14 place-items-center rounded-full ${idx === 0 ? 'bg-gold-light' : 'bg-ground'}`}>
                        <SpaceIcon name={item.icon} size={38} />
                      </span>
                      <span className="grid size-10 place-items-center rounded-full border-[1.5px] border-line text-ink transition group-hover:border-ink group-hover:bg-ink group-hover:text-gold-light">
                        <Icon name="chevron" className="size-5 rtl:rotate-180" />
                      </span>
                    </div>
                    <h2 className="display mt-4 text-lg font-extrabold text-ink">{copy.title}</h2>
                    <p className="mt-1 text-sm leading-6 text-ink-soft">{copy.desc}</p>
                  </div>
                  <span className={`${btnGold} ${btnSmall} w-fit`}>{tc.openScreen}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
