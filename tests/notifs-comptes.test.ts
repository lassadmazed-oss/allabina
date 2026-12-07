import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import {
  ACCOUNT_PERSON_NOTIFICATION_KINDS,
  CLIENT_PERSON_NOTIFICATION_KINDS,
  MONEY_PERSON_NOTIFICATION_KINDS,
  notificationLine,
  PARTNER_NOTIFICATION_KINDS,
  PARTNER_PERSON_NOTIFICATION_KINDS,
  SITE_PERSON_NOTIFICATION_KINDS,
  STAFF_NOTIFICATION_KINDS,
} from '@/lib/notifications'

/**
 * إشعارات الحسابات والمتابعة — الدفعة الخامسة من «ديما تجي نوتيفيكاسيون أي حاجة» (28/11/2026): الحقوق وفضاء الإدارة،
 * شركات المتابعة (تعطات، تسجّلت، دلّ عليها شريك)، صور قصّة النجاح. ولا واحد لفريق الحضيرة.
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20270206090000_notifs_comptes.sql')
const fn = (name: string) => SQL.slice(SQL.indexOf(`create or replace function ${name}(`), SQL.indexOf('$$;', SQL.indexOf(`create or replace function ${name}(`)))

describe('القاعدة', () => {
  it('الأنواع الجديدة في القائمة، والقائمة كاملة', () => {
    const list = SQL.slice(SQL.indexOf('add constraint notifications_kind_check'), SQL.indexOf('));', SQL.indexOf('add constraint notifications_kind_check')))
    for (const k of ['request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer', 'site_need_decided', 'story_mission', 'site_transport_decided', ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation' && x !== 'staff.site_advance_request' && x !== 'staff.site_worker_no_rate' && x !== 'staff.site_no_report'), ...PARTNER_NOTIFICATION_KINDS, ...SITE_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'site_advance_refused' && x !== 'site_pay_day' && x !== 'site_worker_rate_changed' && x !== 'site_worker_paid_office' && x !== 'site_float_returned'), ...MONEY_PERSON_NOTIFICATION_KINDS, ...PARTNER_PERSON_NOTIFICATION_KINDS, ...CLIENT_PERSON_NOTIFICATION_KINDS.filter((x) => x !== 'lead_replied'), ...ACCOUNT_PERSON_NOTIFICATION_KINDS]) {
      expect(list, k).toContain(`'${k}'`)
    }
  })

  it('الطرق، وما فمّا حتّى رابط تحت الحضيرة', () => {
    expect(SQL).toContain("('staff.prospect_referred', 'suppliers.followup'),")
    expect(SQL).toContain("('staff.story_media', 'media.publish')")
    expect(SQL).not.toContain('/admin/chantiers/')
  })

  it('شركات المتابعة: إشعار واحد لكلّ واحد بعددها، موش كي ياخذها لروحو', () => {
    const added = fn('on_prospects_added')
    expect(added).toContain("'count', count(*)")
    expect(added).toContain('where p.owner_id is distinct from p.created_by')
    expect(added).toContain('group by p.owner_id;')
    expect(added).toContain('where p.referred_by is not null')
    const changed = fn('on_prospects_changed')
    expect(changed).toContain('and n.owner_id is distinct from n.updated_by')
    expect(changed).toContain('where o.supplier_id is null and n.supplier_id is not null;')
    expect(SQL).toContain('referencing old table as old_prospects new table as new_prospects')
  })
})

describe('من العمليات', () => {
  it('الحقوق وفضاء الإدارة: للشخص (والتبديل لروحو ممنوع من قبل)', () => {
    const users = read('lib/actions/users.ts')
    expect(users.match(/await notifyUser\(userId, 'account_rights_changed', \{\}, '\/admin'\)/g)).toHaveLength(4)
    const team = read('lib/actions/team.ts')
    expect(team).toContain("await notifyUser(userId, 'admin_opened', {}, '/admin')")
    expect(team).toContain("await notifyUser(userId, 'admin_closed', {}, null)")
  })

  it('صور القصّة: لمسؤول المونتاج، مرّة في نصف ساعة لكلّ حضيرة، موش اللي رفعها', () => {
    const lib = read('lib/notify-user.ts')
    expect(lib).toContain('export const STORY_NOTICE_MINUTES = 30')
    expect(lib).toContain(".eq('payload->>project', projectId)")
    expect(lib).toContain("await notifyStaffExcept('media.publish', 'staff.story_media',")
    expect(lib).toContain('`/admin/montage/${projectId}`, uploader)')
    const story = read('lib/actions/story-media.ts')
    expect(story.match(/await notifyStoryMedia\(projectId, session\.userId\)/g)).toHaveLength(2)
  })
})

describe('الجمل', () => {
  const row = (kind: string, payload: Record<string, string | number>) => ({ id: 1, kind, request_id: null, payload, link: '/admin', read_at: null, created_at: '2026-11-28T15:00:00Z' })

  it('بالعربي', () => {
    expect(notificationLine(row('account_rights_changed', {}), ar, 'ar').text).toBe('صلاحياتك في الإدارة تبدّلت')
    expect(notificationLine(row('prospect_assigned', { ref: 'PRS-00012', name: 'مواد الساحل', count: 1 }), ar, 'ar').text).toBe('شركة تعطاتلك تتابعها: مواد الساحل')
    const many = notificationLine(row('prospect_assigned', { ref: 'PRS-00012', name: 'مواد الساحل', count: 40 }), ar, 'ar')
    expect(many.text).toBe('40 شركات تعطاولك تتابعهم')
    expect(many.ref).toBeNull()
    expect(notificationLine(row('prospect_signed_up', { ref: 'PRS-00012', name: 'مواد الساحل' }), ar, 'ar').text).toBe('شركة من اللي تتابعهم تسجّلت: مواد الساحل')
    expect(notificationLine(row('staff.prospect_referred', { ref: 'PRS-00013', name: 'نجارة الوطن', by: 'مواد الساحل' }), ar, 'ar').text).toBe('شريك دلّ على شركة: نجارة الوطن — مواد الساحل')
    expect(notificationLine(row('staff.story_media', { site: 'فيلا صفاقس' }), ar, 'ar').text).toBe('صور ولّا فيديوهات جديدة لقصّة النجاح — فيلا صفاقس')
  })

  it('كلّ نوع عندو جملة بالعربي والفرنسي', () => {
    for (const dict of [ar, fr]) {
      const kinds = dict.notify.kinds as Record<string, string>
      for (const k of [...ACCOUNT_PERSON_NOTIFICATION_KINDS, 'prospects_assigned', 'staff.prospect_referred', 'staff.story_media']) expect(kinds[k], k).toBeTruthy()
    }
  })
})
