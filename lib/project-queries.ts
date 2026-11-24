import 'server-only'
import { cache } from 'react'
import { sb } from '@/lib/supabase'

/** مرجعيات المشاريع — مرّة واحدة في الطلب */

export type Named = { code: string; name_ar: string; name_fr: string }

export const getProjectTypes = cache(async (): Promise<Named[]> => {
  const { data } = await sb().from('project_types').select('code, name_ar, name_fr').eq('is_active', true).order('sort')
  return (data ?? []) as Named[]
})

export const getFinishingLevels = cache(async (): Promise<Named[]> => {
  const { data } = await sb().from('finishing_levels').select('code, name_ar, name_fr').order('sort')
  return (data ?? []) as Named[]
})

/** موظّفون مفعَّلون — من يُختار منهم المسؤول التقني */
export const getActiveStaff = cache(async (): Promise<{ id: string; full_name: string }[]> => {
  const { data } = await sb().from('users').select('id, full_name').eq('kind', 'staff').eq('status', 'active').order('full_name')
  return (data ?? []) as { id: string; full_name: string }[]
})

export type LaborCategory = { id: string; code: string; name_ar: string; name_fr: string; is_active: boolean }

export const getLaborCategories = cache(async (): Promise<LaborCategory[]> => {
  const { data } = await sb().from('labor_categories').select('id, code, name_ar, name_fr, is_active').order('sort')
  return (data ?? []) as LaborCategory[]
})

export type Equipment = { id: string; code: string; name_ar: string; name_fr: string; unit: string; amount: number }

export const getCurrentEquipment = cache(async (): Promise<Equipment[]> => {
  const { data } = await sb().from('equipment_rates').select('id, code, name_ar, name_fr, unit, amount').eq('is_current', true).order('name_fr')
  return ((data ?? []) as Equipment[]).map((e) => ({ ...e, amount: Number(e.amount) }))
})

// ───────────────────────────────────────────────── بطاقة المشروع (24/11/2026)

export type Installment = { id: string; label: string; amount: number; percent: number | null; due_date: string | null; phase_code: string | null }

/** أقساط العقد بترتيب كتابتها */
export async function getInstallments(projectId: string): Promise<Installment[]> {
  const { data } = await sb().from('project_installments').select('id, label, amount, percent, due_date, phase_code').eq('project_id', projectId).order('sort').order('created_at')
  return ((data ?? []) as Installment[]).map((r) => ({ ...r, amount: Number(r.amount), percent: r.percent === null ? null : Number(r.percent) }))
}

export type ProjectClient = { name: string; phone: string | null; request: { id: string; ref: string } | null }

/**
 * حريف المشروع: المكتوب في بطاقته؛ وإن لم يُكتب (مشروع فُتح من مطلب في المنصّة) فصاحب المطلب المربوط به.
 * `seesClients`: من يحقّ له الاطّلاع على الحرفاء (citizens.read). غيره (المهندس، مسؤول المشتريات) يرى اسم
 * حريف البطاقة بلا هاتفه، ولا يرى شيئاً من المطلب.
 */
export async function getProjectClient(project: { id: string; client_name: string | null; client_phone: string | null }, seesClients: boolean): Promise<ProjectClient | null> {
  if (project.client_name) return { name: project.client_name, phone: seesClients ? project.client_phone : null, request: null }
  if (!seesClients) return null
  const { data } = await sb().from('housing_requests').select('id, ref, citizens(full_name, phone)').eq('project_id', project.id).order('created_at').limit(1).maybeSingle()
  const citizen = (data?.citizens as unknown as { full_name: string; phone: string } | null) ?? null
  if (!data || !citizen) return null
  return { name: citizen.full_name, phone: citizen.phone, request: { id: data.id as string, ref: data.ref as string } }
}
