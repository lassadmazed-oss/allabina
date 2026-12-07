import { Card, Empty, PageHeader, tdCls } from '@/components/ui'
import { requireStaff } from '@/lib/auth'
import { ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { espAdmin } from '@/lib/i18n/esp-admin'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).journal.title }
}

type Entry = {
  id: number
  actor_label: string | null
  action: string
  entity: string
  entity_id: string | null
  note: string | null
  created_at: string
}

const stamp = (iso: string) => {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** سجلّ التدقيق (§10.3) — للقراءة فقط: لا زرّ تعديل ولا حذف، والقاعدة ترفضهما أصلاً */
export default async function JournalPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  await requireStaff(locale, 'audit.read')

  const { data } = await sb()
    .from('audit_logs')
    .select('id, actor_label, action, entity, entity_id, note, created_at')
    .order('created_at', { ascending: false })
    .limit(150)
  const entries = (data ?? []) as Entry[]
  // رمزٌ بلا ترجمة يُعرض كما هو — لا يختفي سطرٌ من السجلّ
  // + عمليات باك-أوفيس «استوديو التصميم» (محضر التسليم…) من قاموسها هي
  const actions = { ...(t.journal.actions as Record<string, string>), ...espAdmin(locale).journal } as Record<string, string>
  const entities = t.journal.entities as Record<string, string>

  return (
    <>
      <PageHeader title={t.journal.title} lede={t.journal.lede} />
      <Card>
        {entries.length === 0 ? (
          <Empty>{t.journal.empty}</Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="ui-th">{t.common.date}</th>
                  <th className="ui-th">{t.journal.who}</th>
                  <th className="ui-th">{t.journal.action}</th>
                  <th className="ui-th">{t.journal.target}</th>
                  <th className="ui-th">{t.common.note}</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id}>
                    <td className={`${tdCls} num text-xs text-muted`}>{ltr(stamp(e.created_at))}</td>
                    <td className="ui-td">{e.actor_label ?? '—'}</td>
                    <td className={`${tdCls} text-sm font-semibold text-brand`}>{actions[e.action] ?? ltr(e.action)}</td>
                    <td className={`${tdCls} text-xs text-muted`}>
                      {entities[e.entity] ?? ltr(e.entity)}
                      {/* المعرّف الطويل (uuid) يُختصر؛ الرمز القصير (دور، وحدة) يُعرض كاملاً */}
                      {e.entity_id && (
                        <span className="block text-faint">{ltr(e.entity_id.length > 24 ? e.entity_id.slice(0, 8) : e.entity_id)}</span>
                      )}
                    </td>
                    <td className={`${tdCls} text-xs text-muted`}>{e.note ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
