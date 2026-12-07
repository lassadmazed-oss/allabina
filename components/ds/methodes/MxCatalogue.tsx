'use client'

import { useState } from 'react'

/**
 * كتالوج العرض (العناصر، البحور القصوى، الكمّيات المرجعية) تحت بطاقات الوثائق: كان في الصفحة القديمة وما رسموش التصميم،
 * فيقعد في «details» بنفس الشكل. الجداول تتبنى كي تتحلّ (قريب 500 عنصر للبلوك وحدو): الصفحة تقعد تحت 1500 عنصر DOM.
 * الكلام والأرقام محضّرين في السيرفر (lib/ds/methods-design.ts، الصفحة).
 */
export type MxCatRows = {
  components: { id: number; ref: string; name: string; bearing: boolean; dims: string; role: string }[]
  spans: { id: number; usage: string; load: string; assembly: string; span: string; reinforcement: string }[]
  rules: { id: number; label: string; variant: string | null; condition: string | null; value: string; unit: string }[]
}

export type MxCatLabels = Record<'catalogue' | 'ref' | 'element' | 'dims' | 'role' | 'bearingYes' | 'spans' | 'usage' | 'load' | 'assembly' | 'span' | 'reinforcement' | 'rules' | 'thickness' | 'cm' | 'meter', string>

export default function MxCatalogue({ title, icon, rows, l }: { title: string; icon: string; rows: MxCatRows; l: MxCatLabels }) {
  const [open, setOpen] = useState(false)
  const base = `/ds/icons/ai/${icon}`
  return (
    <details className="mx-cat" data-reveal onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>
        {/* eslint-disable-next-line @next/next/no-img-element -- أيقونة التصميم بنسخها */}
        <img className="ic3d" src={`${base}.webp`} srcSet={`${base}-64.webp 64w, ${base}-128.webp 128w`} sizes="32px" alt="" width={256} height={256} loading="lazy" decoding="async" />
        <span>
          {title} · {l.catalogue}
        </span>
        <b>{rows.components.length}</b>
      </summary>
      {open && (
        <>
          {rows.components.length > 0 && (
            <div className="mx-tbl-wrap">
              <table className="mx-tbl">
                <thead>
                  <tr>
                    <th>{l.ref}</th>
                    <th>{l.element}</th>
                    <th>{l.dims}</th>
                    <th>{l.role}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.components.map((c) => (
                    <tr key={c.id}>
                      <td className="mx-tbl-ref" dir="ltr">
                        {c.ref}
                      </td>
                      <td>
                        {c.name}
                        {c.bearing && <span className="mx-tbl-tag">{l.bearingYes}</span>}
                      </td>
                      <td>{c.dims ? <bdi dir="ltr">{c.dims}</bdi> : '—'}</td>
                      <td>{c.role || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rows.spans.length > 0 && (
            <>
              <p className="mx-tbl-h">{l.spans}</p>
              <div className="mx-tbl-wrap">
                <table className="mx-tbl">
                  <thead>
                    <tr>
                      <th>{l.usage}</th>
                      <th>{l.load}</th>
                      <th>{l.assembly}</th>
                      <th>{l.span}</th>
                      <th>{l.reinforcement}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.spans.map((s) => (
                      <tr key={s.id}>
                        <td>{s.usage}</td>
                        <td>
                          <bdi dir="ltr">{s.load} kN/m²</bdi>
                        </td>
                        <td>
                          <bdi dir="ltr">{s.assembly}</bdi>
                        </td>
                        <td>
                          <b>
                            <bdi dir="ltr">{s.span}</bdi> {l.meter}
                          </b>
                        </td>
                        <td>{s.reinforcement ? <bdi dir="ltr">{s.reinforcement}</bdi> : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {rows.rules.length > 0 && (
            <>
              <p className="mx-tbl-h">{l.rules}</p>
              <ul className="mx-rules">
                {rows.rules.map((r) => (
                  <li key={r.id}>
                    <span>
                      <b>{r.label}</b>
                      {r.variant && (
                        <small>
                          {l.thickness} <bdi dir="ltr">{r.variant}</bdi> {l.cm}
                        </small>
                      )}
                      {r.condition && <small>{r.condition}</small>}
                    </span>
                    <strong>
                      <bdi dir="ltr">{r.value}</bdi> <small>{r.unit}</small>
                    </strong>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </details>
  )
}
