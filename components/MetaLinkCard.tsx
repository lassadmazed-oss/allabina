import { Card, Pill, btnDanger, btnGhost, btnPrimary, btnSmall } from '@/components/ui'
import { disconnectMetaAction } from '@/lib/actions/meta'
import { formatDate } from '@/lib/format'
import type { Dict, Locale } from '@/lib/i18n'
import type { MetaConnection } from '@/lib/meta'

/**
 * الربط مع فيسبوك وإنستغرام (25/11/2026، «i want a full link»): مرّة وحدة. يبان في «المونتاج والنشر» وفي
 * «المنشورات ← الحسابات» (30/11/2026) — نفس الربط ونفس الصفحة.
 */
export default function MetaLinkCard({ locale, t, meta, ready, className = '' }: { locale: Locale; t: Dict; meta: MetaConnection | null; ready: boolean; className?: string }) {
  const m = t.montage
  return (
    <Card title={m.metaTitle} hint={m.metaLede} className={className}>
      <div id="meta-link" className="grid gap-3">
        {meta ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Pill tone="green">{m.metaConnected}</Pill>
              <span className="text-ink">
                {m.metaPage}: <strong>{meta.pageName}</strong>
              </span>
              <span className="text-muted">·</span>
              <span className="text-ink">
                {m.metaIg}: {meta.igUsername ? <strong dir="ltr">@{meta.igUsername}</strong> : <span className="text-bad">—</span>}
              </span>
            </div>
            {!meta.igUserId && <p className="text-xs leading-6 text-warn">{m.metaIgMissing}</p>}
            <p className="text-xs text-faint">
              {meta.connectedBy && `${m.metaBy}: ${meta.connectedBy} · `}
              <span className="num">{formatDate(meta.connectedAt)}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {/* رابط عادي (موش Link): الخادم يحوّل لفيسبوك */}
              <a id="meta-reconnect" href={`/api/meta/connect?locale=${locale}`} className={`${btnGhost} ${btnSmall}`}>
                {m.metaReconnect}
              </a>
              <form action={disconnectMetaAction}>
                <input type="hidden" name="locale" value={locale} />
                <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                  {m.metaDisconnect}
                </button>
              </form>
            </div>
          </>
        ) : ready ? (
          <div>
            <a id="meta-connect" href={`/api/meta/connect?locale=${locale}`} className={btnPrimary}>
              {m.metaConnect}
            </a>
          </div>
        ) : (
          <p className="text-sm text-muted">{m.metaKeysMissing}</p>
        )}
      </div>
    </Card>
  )
}
