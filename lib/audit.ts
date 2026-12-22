import 'server-only'
import { sb } from '@/lib/supabase'
import type { Session } from '@/lib/auth'

/**
 * سجلّ التدقيق — «Journalisation des actions sensibles» (§10.3).
 *
 * يُكتب بعد نجاح العملية، ولا يُسقطها إن تعذّر: سجلٌّ لم يُكتب يُبلَّغ عنه
 * في سجلّ الخادم، ولا يُلغي مصادقةً تمّت فعلاً. والجدول نفسه لا يقبل
 * تعديلاً ولا حذفاً (trigger في القاعدة).
 */
export async function audit(
  actor: Pick<Session, 'userId' | 'fullName'> | null,
  action: string,
  entity: string,
  entityId: string | null,
  details: { before?: unknown; after?: unknown; note?: string | null } = {}
): Promise<void> {
  const { error } = await sb()
    .from('audit_logs')
    .insert({
      actor_id: actor?.userId ?? null,
      actor_label: actor?.fullName ?? null,
      action,
      entity,
      entity_id: entityId,
      before: details.before ?? null,
      after: details.after ?? null,
      note: details.note ?? null,
    })
  if (error) console.error('audit', action, entity, entityId, error.message)
}

/** نفس العملية على برشا حاجات (المصادقة الجماعية، 22/12/2026): سطر لكلّ وحدة، في كتابة وحدة */
export async function auditMany(
  actor: Pick<Session, 'userId' | 'fullName'>,
  action: string,
  entity: string,
  rows: readonly { id: string; after?: unknown }[]
): Promise<void> {
  const { error } = await sb()
    .from('audit_logs')
    .insert(rows.map((row) => ({ actor_id: actor.userId, actor_label: actor.fullName, action, entity, entity_id: row.id, before: null, after: row.after ?? null, note: null })))
  if (error) console.error('audit', action, entity, rows.length, error.message)
}
