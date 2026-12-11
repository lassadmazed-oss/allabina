import { Btn, PageHead } from '@/components/admin/kit'
import PrimeSimulator from '@/components/admin/prime/PrimeSimulator'
import { requireStaff } from '@/lib/auth'
import { toLocale } from '@/lib/i18n'
import { primeDict } from '@/lib/i18n/prime'
import { getPrimeBoard } from '@/lib/prime-queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: primeDict(toLocale((await params).locale)).simTitle }
}

/**
 * «محاكي البريم» (11/12/2026): القواعد الماشية من «قواعد البريم» على ثلاثي — شنو يربح واحد، والفريق كامل، وقدّاش يكلّف.
 * الحساب في المتصفّح (lib/prime.ts)، وما يتسجّل حتّى شيء.
 */
export default async function PrimeSimulatorPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const d = primeDict(locale)
  await requireStaff(locale, 'staff.read')
  const { rules, settings } = await getPrimeBoard()
  const back = `/${locale}/admin/equipe/primes`
  return (
    <>
      <PageHead
        back={{ href: back, label: d.rulesLink }}
        title={d.simTitle}
        sub={d.simSub}
        action={
          <Btn href={back} kind="line" ai="coins">
            {d.rulesLink}
          </Btn>
        }
      />
      <PrimeSimulator rules={rules.filter((r) => r.active)} settings={settings} locale={locale} d={d} />
    </>
  )
}
