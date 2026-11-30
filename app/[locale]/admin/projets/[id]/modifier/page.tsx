import { notFound } from 'next/navigation'
import ProjectForm from '@/components/ProjectForm'
import { Card, Flash, PageHeader } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { getConstructionMethods } from '@/lib/construction-queries'
import { isUuid } from '@/lib/form'
import { getDict, toLocale } from '@/lib/i18n'
import { getActiveStaff, getFinishingLevels, getProjectTypes } from '@/lib/project-queries'
import { getGovernorates } from '@/lib/queries'
import { sb } from '@/lib/supabase'
import { getVatRate } from '@/lib/vat-settings'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).projects.editCard }
}

/**
 * «عدّل البطاقة» — شاشة وحدها (قاعدته: كلّ زرّ يفتح شاشة جديدة). لمن يدير المشاريع فقط؛ بعد الحفظ
 * يرجع للبطاقة برسالتها في أعلاها.
 */
export default async function EditProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ ok?: string; err?: string }>
}) {
  const { locale: rawLocale, id } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  // البطاقة لمن يفتح المشاريع؛ خانات العقد لمن يكتب العقد (25/11/2026)
  const session = await requireStaff(locale, 'projects.file')
  if (!isUuid(id)) notFound()

  const [{ data: project }, types, levels, governorates, staff, methods] = await Promise.all([
    sb().from('projects').select('*').eq('id', id).maybeSingle(),
    getProjectTypes(),
    getFinishingLevels(),
    getGovernorates(),
    getActiveStaff(),
    getConstructionMethods(false),
  ])
  if (!project) notFound()
  // المسؤول التقني الحالي يبقى في القائمة ولو أُوقف حسابه
  const lead = staff.some((u) => u.id === project.technical_lead_id) ? staff : [...staff, { id: project.technical_lead_id as string, full_name: '—' }]

  return (
    <>
      <PageHeader title={t.projects.editCard} lede={`${project.ref} · ${project.name}`} />
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <Card>
        <ProjectForm
          locale={locale}
          t={t}
          types={types}
          levels={levels}
          methods={methods}
          governorates={governorates}
          staff={lead}
          contract={session.permissions.has('projects.contract')}
          values={{
            ...project,
            built_area_m2: project.built_area_m2 === null ? null : Number(project.built_area_m2),
            contract_amount: project.contract_amount === null ? null : Number(project.contract_amount),
            // عقد ما تكتبش (بلا مبلغ): الخانة تبدا بنسبة الإدارة؛ العقد المكتوب يقعد بنسبتو
            contract_vat_rate: project.contract_amount === null ? await getVatRate() : Number(project.contract_vat_rate),
          }}
        />
      </Card>
    </>
  )
}
