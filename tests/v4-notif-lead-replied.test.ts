import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { CLIENT_PERSON_NOTIFICATION_KINDS, notificationLine, type NotificationRow } from '@/lib/notifications'

/** V4 (07/12/2026): الشريك جاوب على مطلب الحريف من المنصّة ← الحريف يوصلو «lead_replied». */

const list = (file: string) => {
  const sql = readFileSync(`supabase/migrations/${file}`, 'utf8')
  const i = sql.indexOf('add constraint notifications_kind_check')
  return [...sql.slice(i, sql.indexOf('));', i)).matchAll(/'([^']+)'/g)].map((m) => m[1])
}
const row = (payload: NotificationRow['payload']): NotificationRow => ({
  id: 1, kind: 'lead_replied', request_id: null, payload, link: '/citoyen/projet', read_at: null, created_at: '2026-12-07T20:00:00Z',
})

describe('lead_replied', () => {
  it('the new rule keeps every kind of the previous one and adds lead_replied', () => {
    const before = list('20270330090000_packs_portfolio_reponses.sql')
    const after = list('20270409090009_v4_notif_lead_replied.sql')
    expect(before.length).toBeGreaterThan(80)
    expect(after).toEqual([...before, 'lead_replied'])
    expect(CLIENT_PERSON_NOTIFICATION_KINDS).toContain('lead_replied')
  })

  it('reads as one line: company, price, delay', () => {
    expect(notificationLine(row({ company: 'Béton Sfax', price: 12500, delay_days: 10 }), ar, 'ar').text)
      .toMatch(/^جاك ردّ على مطلبك: Béton Sfax — .*12.?500.* · المدّة 10 أيّام$/)
    // 11 and more: the singular (10/12/2026)
    expect(notificationLine(row({ company: 'Béton Sfax', price: 12500, delay_days: 12 }), ar, 'ar').text).toMatch(/ · المدّة 12 يوم$/)
    expect(notificationLine(row({ company: 'Béton Sfax', price: 12500, delay_days: 10 }), fr, 'fr').text)
      .toMatch(/^Réponse à votre demande: Béton Sfax — .*12.?500.* · délai 10 jours$/)
  })

  it('price and delay are optional', () => {
    expect(notificationLine(row({ company: 'Béton Sfax' }), ar, 'ar').text).toBe('جاك ردّ على مطلبك: Béton Sfax')
    expect(notificationLine(row({}), fr, 'fr').text).toBe('Réponse à votre demande')
  })

  it('keeps its link to the client project', () => {
    expect(notificationLine(row({ company: 'X' }), ar, 'ar').href).toContain('/citoyen/projet')
  })
})
