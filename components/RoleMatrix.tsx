'use client'

import { tdCls } from '@/components/ui'

/**
 * مصفوفة صلاحيات الأدوار (الحسابات والأدوار) — يرسمها المتصفّح من معطيات قصيرة (السرعة، 25/11/2026).
 *
 * قبل: الخادم يرسم 75 صلاحية × 16 دور = قرابة 1200 خانة، ويبعثها مرّتين (الصفحة، ومعطياتها لـReact): أثقل صفحة
 * في الموقع (838 كيلو). توّا: الخادم يبعث القائمتين وشكون عندو شنوّا، والخانات تترسم هنا — نفس الجدول، نفس الأسماء
 * (grant:<الدور> = الصلاحية)، نفس العملية اللي تحفظ. المقفول (المدير العامّ، إدارة الحسابات) يُعرض ولا يُرسَل.
 */

export type MatrixRole = { id: number; code: string; name: string; editable: boolean }
export type MatrixPermission = { code: string; label: string; locked: boolean }

export default function RoleMatrix({
  roles,
  permissions,
  granted,
  labels,
}: {
  roles: MatrixRole[]
  permissions: MatrixPermission[]
  /** «الدور:الصلاحية» */
  granted: string[]
  labels: { yes: string; no: string; locked: string }
}) {
  const has = new Set(granted)
  return (
    <tbody>
      {permissions.map((p) => (
        <tr key={p.code}>
          <td className="ui-td">{p.label}</td>
          {roles.map((r) => {
            const on = has.has(`${r.code}:${p.code}`)
            return (
              <td key={r.id} className={`${tdCls} text-center`}>
                {!r.editable || p.locked ? (
                  on ? (
                    <span className="font-bold text-ok" title={labels.locked} aria-label={`${labels.yes} — ${labels.locked}`}>
                      ✓
                    </span>
                  ) : (
                    <span className="text-line-strong" title={labels.locked} aria-label={`${labels.no} — ${labels.locked}`}>
                      ·
                    </span>
                  )
                ) : (
                  <input
                    type="checkbox"
                    name={`grant:${r.code}`}
                    value={p.code}
                    defaultChecked={on}
                    aria-label={`${r.name} — ${p.label}`}
                    className="size-4 accent-[#12313c]"
                  />
                )}
              </td>
            )
          })}
        </tr>
      ))}
    </tbody>
  )
}
