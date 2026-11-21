import DirectEmailPage from '@/components/DirectEmailPage'
import { getDict, toLocale } from '@/lib/i18n'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).mailbox.composeButton }
}

/** «ابعث إيميل» للحريف */
export default async function ClientEmailPage(props: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  return <DirectEmailPage {...props} audience="client" />
}
