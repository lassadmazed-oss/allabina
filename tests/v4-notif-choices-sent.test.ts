import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { notificationLine, type NotificationRow } from '@/lib/notifications'

/**
 * V4 (manager, 09/12/2026): a client sends the finishes for one of his requests → the team sees it in the bell
 * («staff.choices_sent»), with a link to that request's «اختيارات الحريف» card. Bell only, no email.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const MIGRATION = '20270412090000_v4_notif_choices_sent.sql'
const list = (file: string) => {
  const sql = read(`supabase/migrations/${file}`)
  const i = sql.indexOf('add constraint notifications_kind_check')
  return [...sql.slice(i, sql.indexOf('));', i)).matchAll(/'([^']+)'/g)].map((m) => m[1])
}
const row = (payload: NotificationRow['payload']): NotificationRow => ({
  id: 1, kind: 'staff.choices_sent', request_id: null, payload, link: '/admin/demandes/f47f7f60-d756-44e2-bfcf-d8a4741f441c#choix', read_at: null, created_at: '2026-12-09T10:00:00Z',
})

describe('staff.choices_sent', () => {
  it('the new rule keeps every kind of the previous one and adds staff.choices_sent', () => {
    const before = list('20270409090009_v4_notif_lead_replied.sql')
    const after = list(MIGRATION)
    expect(before.length).toBeGreaterThan(80)
    expect(after).toEqual([...before, 'staff.choices_sent'])
  })

  it('is routed to the people who follow the requests, and writes no history kind', () => {
    const sql = read(`supabase/migrations/${MIGRATION}`)
    expect(sql).toMatch(/insert into notification_routes \(kind, permission_code\) values\s*\('staff\.choices_sent', 'citizens\.requests'\)\s*on conflict \(kind\) do nothing;/)
    expect(sql).not.toMatch(/alter table application_history/i)
  })

  it('is sent from the tied branch of «ابعث اختياراتي», only after the one row changed, with the link to #choix', () => {
    const source = read('lib/actions/board.ts')
    const send = source.slice(source.indexOf('export async function sendBoardAction('))
    const tied = send.slice(send.indexOf('const tied = board.project.request_id'), send.indexOf("rpc('create_housing_request'"))
    const call = "await notifyStaffExcept('citizens.requests', 'staff.choices_sent', { ref: req.ref, name: session.fullName, total: board.totals.choices }, `/admin/demandes/${tied}#choix`, session.userId)"
    expect(tied).toContain(call)
    expect(tied.indexOf('if (sentRows?.length !== 1)')).toBeLessThan(tied.indexOf(call))
    expect(tied.indexOf(call)).toBeLessThan(tied.indexOf("redirect(withFlash(`/${locale}/citoyen/demandes/${tied}`, 'ok', 'choices_sent'))"))
    expect(source).toContain("import { notifyStaffExcept } from '@/lib/notify-user'")
  })

  it('reads as one line in the bell: who, and for how much', () => {
    expect(notificationLine(row({ ref: 'DEM-00002', name: 'مواطن', total: 12400 }), ar, 'ar').text)
      .toMatch(/^حريف بعث اختيارات التشطيبات: مواطن — .*12.?400.*$/)
    expect(notificationLine(row({ ref: 'DEM-00002', name: 'Sami', total: 12400 }), fr, 'fr').text)
      .toMatch(/^Un client a envoyé ses choix de finitions: Sami — .*12.?400.*$/)
    expect(notificationLine(row({ ref: 'DEM-00002' }), fr, 'fr').text).toBe('Un client a envoyé ses choix de finitions')
    expect(notificationLine(row({ ref: 'DEM-00002' }), ar, 'ar').ref).toBe('DEM-00002')
    expect(notificationLine(row({ ref: 'DEM-00002' }), ar, 'ar').href).toContain('/admin/demandes/f47f7f60-d756-44e2-bfcf-d8a4741f441c#choix')
  })
})
