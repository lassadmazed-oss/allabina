import 'server-only'
import type { PrimeCorrection, PrimeItemKind } from '@/lib/prime'
import { notifyUser } from '@/lib/notify-user'
import { sb } from '@/lib/supabase'

/**
 * البريم، القطعة 3ب (11/12/2026، Saif: «ابنيها بالاقتراحات هذي»): «تصحيح في بريمك» — الموظّف يعرف وقتها كي فاتورة
 * ولّا دفعة خذا عليها بريم في ثلاثي مسكّر تتلغى (السطر الناقص يدخل في الكشف الجاي)، وكي دفعة متأخّرة تزيدلو.
 * ما يكسرش حتّى عملية: الإلغاء يكمل حتّى كي الإشعار يطيح.
 */

const LINK = '/admin/compte/prime#corrections'
const dinars = (m: number) => Math.round(m) / 1000

/** فاتورة باك ولّا دفعة حريف تلغات: كلّ واحد خذا عليها في كشف مسكّر (نهار التسكير ولّا تصحيح متأخّر) ياخذ إشعار */
export async function notifyPrimeCancellation(kind: PrimeItemKind, itemId: string): Promise<void> {
  try {
    const [items, late] = await Promise.all([
      sb()
        .from('prime_statement_items')
        .select('staff_id, label, amount_millimes, statement:prime_statements!inner(quarter), staff:staff_files(user_id)')
        .eq('kind', kind)
        .eq('item_id', itemId)
        .not('staff_id', 'is', null)
        .gt('amount_millimes', 0)
        .limit(50),
      sb()
        .from('prime_corrections')
        .select('staff_id, label, origin_quarter, amount_millimes, staff:staff_files(user_id)')
        .eq('kind', kind)
        .eq('item_id', itemId)
        .not('staff_id', 'is', null)
        .limit(50),
    ])
    // نفس الواحد على نفس الفاتورة: مجموع اللي خذاه (نهار التسكير + التصحيحات)
    const owed = new Map<string, { user: string; label: string; quarter: string; amount: number }>()
    const add = (staff: unknown, label: unknown, quarter: string, amount: number) => {
      const user = (staff as { user_id: string | null } | null)?.user_id
      if (!user || !amount) return
      const was = owed.get(user)
      owed.set(user, { user, label: String(label ?? ''), quarter, amount: (was?.amount ?? 0) + amount })
    }
    for (const r of items.data ?? []) add(r.staff, r.label, (r.statement as unknown as { quarter: string }).quarter, Number(r.amount_millimes))
    for (const r of late.data ?? []) add(r.staff, r.label, r.origin_quarter as string, Number(r.amount_millimes))
    for (const o of owed.values()) {
      if (o.amount <= 0) continue
      await notifyUser(o.user, 'prime_correction', { amount: -dinars(o.amount), label: o.label, origin: o.quarter, reason: 'cancelled' }, LINK)
    }
  } catch {
    // الإشعار ما يكسرش الإلغاء
  }
}

/** نهار التسكير: اللي جاتو دفعة متأخّرة (سطر زايد) ياخذ إشعار — الملغاة خذاو إشعارهم وقت الإلغاء */
export async function notifyLateCorrections(corrections: readonly PrimeCorrection[]): Promise<void> {
  try {
    const late = corrections.filter((c) => c.staffId && c.reason === 'late' && c.amount > 0)
    if (!late.length) return
    const { data } = await sb()
      .from('staff_files')
      .select('id, user_id')
      .in('id', [...new Set(late.map((c) => c.staffId as string))])
    const userOf = new Map((data ?? []).map((f) => [f.id as string, (f.user_id as string | null) ?? null]))
    for (const c of late) {
      const user = userOf.get(c.staffId as string)
      if (user) await notifyUser(user, 'prime_correction', { amount: dinars(c.amount), label: c.label, origin: c.originQuarter, reason: 'late' }, LINK)
    }
  } catch {
    // الإشعار ما يكسرش التسكير
  }
}
