import 'server-only'
import { cache } from 'react'
import { pipelineStage, type PipelineStage } from '@/lib/pipeline'
import { sb } from '@/lib/supabase'

export type PipelineCard = {
  id: string
  ref: string
  status: string
  stage: PipelineStage
  work_kind: string
  housing_type: string
  linear_meters: number | null
  space_kind: string | null
  city: string | null
  governorate_code: string
  created_at: string
  updated_at: string
  citizen: string
  offerRef: string | null
  offerAt: string | null
}

/**
 * كلّ المطالب بمرحلتها. القراءة مرّة في الطلب (`cache`): القائمة ولوحة القيادة والصفحة تقرأ نفس الشيء.
 * المرحلة من حالة المطلب، ديفي مشروعه، وآخر عرض بُعث له (lib/pipeline.ts).
 */
export const getPipeline = cache(async (): Promise<PipelineCard[]> => {
  const [{ data: requests }, { data: offers }, { data: estimates }] = await Promise.all([
    sb()
      .from('housing_requests')
      .select('id, ref, status, work_kind, housing_type, linear_meters, space_kind, city, governorate_code, project_id, created_at, updated_at, citizens(full_name)')
      // السلّة (29/11/2026): المحذوف ما يدخلش للمتابعة ولا للعدّادات
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(1000),
    sb().from('client_offers').select('request_id, ref, status, sent_at').order('sent_at', { ascending: false }).limit(2000),
    sb().from('cost_estimates').select('project_id').limit(5000),
  ])
  const lastOffer = new Map<string, { ref: string; status: string; sent_at: string }>()
  for (const o of offers ?? []) if (!lastOffer.has(o.request_id as string)) lastOffer.set(o.request_id as string, o as { ref: string; status: string; sent_at: string })
  const withEstimate = new Set((estimates ?? []).map((e) => e.project_id as string))

  return (requests ?? []).map((r) => {
    const offer = lastOffer.get(r.id as string) ?? null
    return {
      id: r.id as string,
      ref: r.ref as string,
      status: r.status as string,
      stage: pipelineStage({ status: r.status as string, hasEstimate: !!r.project_id && withEstimate.has(r.project_id as string), lastOffer: offer?.status ?? null }),
      work_kind: (r.work_kind as string) ?? 'construction',
      housing_type: r.housing_type as string,
      linear_meters: r.linear_meters === null ? null : Number(r.linear_meters),
      space_kind: (r.space_kind as string | null) ?? null,
      city: (r.city as string | null) ?? null,
      governorate_code: r.governorate_code as string,
      created_at: r.created_at as string,
      updated_at: r.updated_at as string,
      citizen: ((r.citizens as unknown as { full_name: string } | null)?.full_name ?? '') as string,
      offerRef: offer?.ref ?? null,
      offerAt: offer?.sent_at ?? null,
    }
  })
})

// القائمة ولوحة القيادة تحسبوه في نفس الطلب: مرّة وحدة (السرعة، 25/11/2026)
export const countByStage = cache(async (): Promise<Record<PipelineStage, number>> => {
  const cards = await getPipeline()
  const out = { new: 0, study: 0, devis: 0, offer_sent: 0, accepted: 0, remarks: 0, site: 0, done: 0, closed: 0 } as Record<PipelineStage, number>
  for (const c of cards) out[c.stage]++
  return out
})
