import { Empty, PageHead, Table, type Col } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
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

  // compact (manager 09/12/2026, «admin compact»): no lede; the entries in one box that scrolls; a phone: one card per entry,
  // the action as its title
  const cols: Col[] = [
    { key: 'when', label: t.common.date, phone: 'meta', width: '9rem' },
    { key: 'who', label: t.journal.who, phone: 'meta', width: '12rem' },
    { key: 'action', label: t.journal.action, phone: 'title' },
    { key: 'target', label: t.journal.target, phone: 'meta', width: '11rem' },
    { key: 'note', label: t.common.note, phone: 'sub' },
  ]
  const rows = entries.map((e) => ({
    key: String(e.id),
    cells: {
      when: <span className="num text-xs text-muted">{ltr(stamp(e.created_at))}</span>,
      who: e.actor_label ?? '—',
      action: <span className="text-sm font-semibold text-brand">{actions[e.action] ?? ltr(e.action)}</span>,
      target: (
        <span className="text-xs text-muted">
          {entities[e.entity] ?? ltr(e.entity)}
          {/* المعرّف الطويل (uuid) يُختصر؛ الرمز القصير (دور، وحدة) يُعرض كاملاً */}
          {e.entity_id && <span className="block text-faint">{ltr(e.entity_id.length > 24 ? e.entity_id.slice(0, 8) : e.entity_id)}</span>}
        </span>
      ),
      note: <span className="text-xs text-muted">{e.note ?? ''}</span>,
    },
  }))

  return (
    <>
      <PageHead title={t.journal.title} />
      {entries.length === 0 ? (
        <Empty ai="shield" title={t.journal.empty} />
      ) : (
        <Fit className="ak-fit--card" label={t.journal.title}>
          <Table cols={cols} rows={rows} caption={t.journal.title} />
        </Fit>
      )}
    </>
  )
}
