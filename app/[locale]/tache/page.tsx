import Link from 'next/link'
import { redirect } from 'next/navigation'
import Icon from '@/components/Icon'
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
                  className={`group flex h-full flex-col justify-between gap-4 rounded-2xl border bg-surface p-5 shadow-xs transition hover:border-brand hover:shadow-sm ${
                    idx === 0 ? 'border-gold-light ring-1 ring-gold-light/40' : 'border-line'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`grid size-11 place-items-center rounded-xl ${idx === 0 ? 'bg-brand text-gold-light' : 'bg-gold-soft text-gold'}`}>
                        <Icon name={item.icon} className="size-5" />
                      </span>
                      <span className="text-muted transition group-hover:text-brand">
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
