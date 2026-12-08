import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { Ai } from '@/components/espaces/Ai'
import { BYE_COOKIE } from '@/lib/citizen-account'
import { toLocale } from '@/lib/i18n'
import { settingsText } from '@/lib/i18n/v4/settings'
import '@/styles/v4/client-settings.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: settingsText(toLocale((await params).locale)).bye.title }
}

/**
 * «حسابك تسكّر» — الشاشة اللي يلقاها الحريف بعد «احذف حسابي» (الإعدادات، lib/actions/citizen-account.ts): الجلسة
 * تسكّرت، فما ينجّمش يرجع لفضاءو. تبان لهالمتصفّح برك، دقيقتين بعد الحذف (BYE_COOKIE)؛ غيرها يمشي للصفحة الأولى.
 * ما فيها حتّى معطى شخصي. صفحة بلا رأس (lib/back.ts NEVER_PATHS): ما يرجعلهاش حدّ.
 */
export default async function ByePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  if ((await cookies()).get(BYE_COOKIE)?.value !== '1') redirect(`/${locale}`)
  const x = settingsText(locale).bye

  return (
    <main id="main" className="es cst-bye-page">
      <section className="cst-bye" id="bye" aria-labelledby="bye-title">
        <Ai name="door" size={72} />
        <h1 id="bye-title">{x.title}</h1>
        <p>{x.body}</p>
        <p className="cst-bye-soft">{x.again}</p>
        <p className="cst-bye-soft">{x.thanks}</p>
        <Link href={`/${locale}`} className="es-btn es-btn-ink" id="bye-home">
          {x.home}
        </Link>
      </section>
    </main>
  )
}
