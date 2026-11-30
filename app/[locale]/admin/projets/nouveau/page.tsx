import ProjectForm from '@/components/ProjectForm'
import { Card, Flash, PageHeader } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { getConstructionMethods } from '@/lib/construction-queries'
import { getDict, toLocale } from '@/lib/i18n'
import { getActiveStaff, getFinishingLevels, getProjectTypes } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { getVatRate } from '@/lib/vat-settings'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).projects.new }
}

/**
 * «مشروع جديد» = بطاقة مشروع خذيناه نحنا (24/11/2026): الخدمة، الحريف، العقد، الرزنامة. بعد الحفظ تُفتح
 * البطاقة: أقساطها ووثائقها وحضيرتها من هناك.
 */
export default async function NewProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'projects.file')

  const [types, levels, governorates, staff, vat] = await Promise.all([getProjectTypes(), getFinishingLevels(), getGovernorates(), getActiveStaff(), getVatRate()])

  return (
    <>
      <PageHeader
        title={t.projects.new}
        lede={t.projects.newLede}
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <Card>
        {/* المسؤول التقني المقترَح: من يُنشئ المشروع */}
        <ProjectForm locale={locale} t={t} types={types} levels={levels} methods={await getConstructionMethods(false)} governorates={governorates} staff={staff} values={{ technical_lead_id: session.userId }} contract={session.permissions.has('projects.contract')} defaultVat={vat} />
      </Card>
    </>
  )
}
