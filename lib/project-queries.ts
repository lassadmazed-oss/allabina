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
