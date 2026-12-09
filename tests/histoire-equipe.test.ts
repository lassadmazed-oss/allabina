import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { notificationLine, PARTNER_NOTIFICATION_KINDS, STAFF_NOTIFICATION_KINDS } from '@/lib/notifications'
import { FIELD_ROLES, ROLE_MATRIX, STAFF_ROLES } from '@/lib/rbac'
import { STORY_SHIFTS, accessOf, isStoryShift, storyAccessOf } from '@/lib/sites'

/**
 * قصّة النجاح مهمّة وحدها — صاحب المشروع، 25/11/2026 (كلام منطوق):
 *   «قصة النجاح راهي ميسيون وحدها. ينجم يكون فيها تصوير بروفيسيونيل وإكيب وحدها تخدمها … نعطيها لزوز ولا
 *   ثلاثة من الناس، اللي يمشي الصباح واللي يمشي العشية، ونعطيها للاركتيكت اللي ماشي يصور وللانجينير اللي
 *   ماشي يصور … مش مربوطة بحاجتين، وقصة وحدها.»
 *
 * الخطأ هنا يفتح حضيرة لمن كُلّف بتصويرها فقط: نحرس أنّ التكليف يفتح القصّة وحدها، وأنّ ما عداها من
 * الحضيرة (التقارير، المهامّ، المصاريف) باقٍ وراء بابها.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20270105090000_equipe_histoire.sql')
const ACTIONS = read('lib/actions/sites.ts')
const MEDIA = read('lib/actions/story-media.ts')
const QUERIES = read('lib/site-queries.ts')
const SITE = 'app/[locale]/admin/chantiers/[id]'
const body = (source: string, name: string) => {
  const start = source.indexOf(`export async function ${name}(`)
  expect(start, name).toBeGreaterThan(-1)
  const next = source.indexOf('\nexport async function ', start + 10)
  return source.slice(start, next < 0 ? undefined : next)
}

const perms = (...codes: string[]) => new Set(codes)
const member = (...codes: string[]) => accessOf(perms('sites.work', ...codes), 'architecte')

describe('باب القصّة: التكليف، لا فريق الأشغال', () => {
  it('من كُلّف بالقصّة يحضّرها ولو لم يكن في فريق الأشغال — ولا يأخذ غيرها', () => {
    const story = storyAccessOf(perms('sites.work'), null, 'morning')
    expect(story).toEqual({ site: null, mission: 'morning', prepare: true, publisher: false, manage: false })
    // باب الحضيرة نفسه لا يتبدّل: لا عضوية ← لا دخول
    expect(accessOf(perms('sites.work'), null)).toBeNull()
  })

  it('من ليس موظّفاً يدخل فضاء الحضائر لا يدخل ولو كُتب له تكليف', () => {
    expect(storyAccessOf(perms(), null, 'any')).toBeNull()
    expect(storyAccessOf(perms('projects.read', 'sites.story'), null, 'evening')).toBeNull()
  })

  it('عضوٌ في فريق الأشغال بلا علامة القصّة وبلا تكليف لا يدخل القصّة', () => {
    expect(storyAccessOf(perms('sites.work'), member(), null)).toBeNull()
    expect(storyAccessOf(perms('sites.work', 'sites.tasks', 'sites.pay'), member('sites.tasks', 'sites.pay'), null)).toBeNull()
  })

  it('نفس العضو إذا كُلّف، أو حمل «يحضّر قصّة النجاح»، يحضّرها', () => {
    expect(storyAccessOf(perms('sites.work'), member(), 'evening')).toMatchObject({ mission: 'evening', prepare: true, publisher: false })
    expect(storyAccessOf(perms('sites.work', 'sites.story'), member('sites.story'), null)).toMatchObject({ mission: null, prepare: true })
  })

  it('من يكلّف يدخل بلا تصوير؛ والنشر لمسؤول النشر والمونتاج وحدو، في الحضائر الكلّ (25/11/2026)', () => {
    // «ما فما حتى واحد ينشر … إلا اللي مش نعطيوه البوبليكاسيون»: المصادقة على التقارير ما عادتش تنشر القصّة
    expect(storyAccessOf(perms('sites.work', 'sites.validate'), member('sites.validate'), null)).toBeNull()
    expect(storyAccessOf(perms('sites.work', 'sites.team'), member('sites.team'), null)).toMatchObject({ prepare: false, publisher: false, manage: true })
    // مسؤول النشر: كلّ قصّة، بلا فريق وبلا تكليف
    expect(storyAccessOf(perms('sites.work', 'media.publish'), null, null)).toEqual({ site: null, mission: null, prepare: true, publisher: true, manage: false })
    // مكلَّف بالقصّة يحمل علامة المصادقة لكنّه ليس في فريق الأشغال: يصوّر ولا ينشر ولا يكلّف
    expect(storyAccessOf(perms('sites.work', 'sites.validate', 'sites.team'), null, 'any')).toEqual({ site: null, mission: 'any', prepare: true, publisher: false, manage: false })
  })

  it('الوقت: الصباح، العشية، أيّ وقت — وقيمة غريبة لا تفتح شيئاً', () => {
    expect([...STORY_SHIFTS]).toEqual(['morning', 'evening', 'any'])
    expect(isStoryShift('night')).toBe(false)
    expect(storyAccessOf(perms('sites.work'), null, 'night')).toBeNull()
    expect(SQL).toContain("shift text not null default 'any' check (shift in ('morning', 'evening', 'any')),")
  })
})

describe('القصّة وحدها تُفتح: ما عداها وراء باب الحضيرة', () => {
  it('صفحات القصّة الثلاث تمرّ بباب القصّة', () => {
    const page = read(`${SITE}/histoire/page.tsx`)
    expect(page).toContain("const session = await requireStaff(locale, 'sites.work')")
    expect(page).toContain('const access = await getStoryAccess(session, id)\n  if (!access) notFound()')
    // الاختيار والكتابة والنشر لمسؤول النشر وحدو؛ والتصوير لمن يصوّر في أيّ وقت (الخام)
    expect(page).toContain('const closed = !access.publisher')
    expect(page).toContain('{access.prepare && (\n        <div id="story-add"')
    expect(page).not.toContain('disabled={locked}')
    for (const sub of ['photos', 'video']) {
      const src = read(`${SITE}/histoire/${sub}/page.tsx`)
      expect(src, sub).toContain('const access = await getStoryAccess(session, id)\n  if (!access?.prepare) notFound()')
    }
  })

  it('صفحة الحضيرة: المكلَّف بالقصّة وحدها يرى مهمّته، لا الحضيرة', () => {
    const page = read(`${SITE}/page.tsx`)
    expect(page).toContain('const [access, mission] = await Promise.all([getSiteAccess(session, id), getStoryMission(session.userId, id)])')
    const gate = page.slice(page.indexOf('if (!access) {'), page.indexOf('const canStory'))
    expect(gate).toContain('if (!mission) notFound()')
    expect(gate).toContain('return <StoryMissionLanding ')
    // لا شيء من الحضيرة يُستعمل قبل هذا الباب: القراءات تبدا مع الصلاحية (سرعة، 09/12)، ونتائجها ما تُنتظرش كان بعدو
    expect(gate).not.toMatch(/early|members|reportsRead/)
    // getMembers يتنادى مرّة، داخل early وحدو؛ وearly ما يتستنّى كان تحت الباب، ومنّو برك يجي `members`
    expect(page.match(/getMembers\(/g)).toHaveLength(1)
    expect(page).toContain('const early = Promise.all([projectRead, getPhases(), getPhaseRows(id), getMembers(id), ')
    expect(page.match(/await early|early\.then|= early\b/g)).toBeNull()
    expect(page.indexOf('const [[project, phases, phaseRows, members, ')).toBeGreaterThan(page.indexOf('const canStory'))
    expect(page.indexOf('await Promise.all([\n    early,')).toBeGreaterThan(page.indexOf('const canStory'))
    expect(page.indexOf('members')).toBeGreaterThan(page.indexOf('const canStory'))
    const landing = read('components/StoryTeam.tsx')
    const only = landing.slice(landing.indexOf('export function StoryMissionLanding'))
    for (const link of ['/histoire`', '/histoire/photos`', '/histoire/video`']) expect(only, link).toContain(link)
    for (const closed of ['/rapport', '/dossier', '/besoin', '#taches']) expect(only, closed).not.toContain(closed)
  })

  it('التقرير، الدوسي، وطلب السلعة: باب الحضيرة كما هو، لا باب القصّة', () => {
    for (const sub of ['rapport/[date]/page.tsx', 'dossier/page.tsx', 'besoin/page.tsx']) {
      const src = read(`${SITE}/${sub}`)
      expect(src, sub).toContain('getSiteAccess(session, id)')
      expect(src, sub).not.toContain('getStoryAccess')
      expect(src, sub).not.toContain('getStoryMission')
    }
  })

  it('القائمة: حضيرة دخلها من باب القصّة لا تحمل تقريراً ولا مهامّ ولا مصادقة', () => {
    expect(QUERIES).toContain('const storyOnly = !all && !memberOf.has(p.id)')
    expect(QUERIES).toContain('myTasks: storyOnly ? 0 : count(')
    // ولا مصادقة على حضيرة هو في فريقها (28/11/2026)
    expect(QUERIES).toContain('toValidate: storyOnly || member ? 0 : count(')
    expect(QUERIES).toContain('todayStatus: storyOnly ? null : (')
    const list = read('app/[locale]/admin/chantiers/page.tsx')
    const card = list.slice(list.indexOf('if (s.storyOnly)'), list.indexOf('return (\n              <li key={s.id} className="flex flex-col gap-3 rounded-xl border border-line'))
    expect(card).toContain('/histoire`')
    expect(card).not.toContain('reportHref')
    expect(card).not.toContain('#taches')
  })
})

describe('العمليات', () => {
  it('العنوان واختيار الصور والتصوير: باب القصّة', () => {
    const door = ACTIONS.slice(ACTIONS.indexOf('async function storyDoor('), ACTIONS.indexOf('type ReportRef'))
    expect(door).toContain('const story = await getStoryAccess(session, projectId)')
    expect(door).toContain("if (!story?.prepare) redirect(withFlash(base(locale), 'err', 'not_found'))")
    for (const name of ['saveStoryAction', 'setStoryMediaAction']) {
      expect(body(ACTIONS, name), name).toContain("await requireStaff(locale, 'sites.work')")
      expect(body(ACTIONS, name), name).toContain('const access = await storyDoor(actor, locale, projectId)')
      // مسؤول النشر والمونتاج وحدو (25/11/2026)
      expect(body(ACTIONS, name), name).toContain("if (!access.publisher) redirect(withFlash(page, 'err', 'forbidden'))")
    }
    const gate = MEDIA.slice(MEDIA.indexOf('async function storyGate('), MEDIA.indexOf('async function phaseOf('))
    expect(gate).toContain("if (!access?.prepare) return { error: 'forbidden' }")
  })

  it('النشر لمسؤول النشر والمونتاج، في الحضائر الكلّ — التكليف بالقصّة والمصادقة لا ينشرو (25/11/2026)', () => {
    const publish = body(ACTIONS, 'publishStoryAction')
    expect(publish).toContain("await requireStaff(locale, 'media.publish')")
    expect(publish).not.toContain("'sites.validate'")
    expect(publish).not.toContain('storyDoor')
  })

  it('التكليف والنزع: من يكوّن الفريق، في حضيرة يدخلها، لحسابٍ مفعَّل يدخل الحضائر', () => {
    for (const name of ['addStoryMemberAction', 'removeStoryMemberAction']) {
      expect(body(ACTIONS, name), name).toContain("await requireStaff(locale, 'sites.team')")
      expect(body(ACTIONS, name), name).toContain('await gate(actor, locale, projectId)')
    }
    const add = body(ACTIONS, 'addStoryMemberAction')
    expect(add).toContain("if (!isUuid(userId) || !isStoryShift(shift)) redirect(back('err', 'member_invalid'))")
    expect(add).toContain("if (!staff.some((u) => u.id === userId)) redirect(back('err', 'member_invalid'))")
    expect(add).toContain("await audit(actor, 'story.member_add', 'project', projectId, { after: { user_id: userId, shift } })")
    expect(body(ACTIONS, 'removeStoryMemberAction')).toContain("await audit(actor, 'story.member_remove', 'project', projectId, { before: { user_id: userId } })")
  })

  it('حذف صورة: المكلَّف بالقصّة وحدها يحذف ما في القصّة وما رفعه هو، لا صور تقارير غيره', () => {
    const remove = body(ACTIONS, 'removeSiteMediaAction')
    expect(remove).toContain('const access = story?.site ?? (story?.prepare ? null : await gate(session, locale, projectId))')
    expect(remove).toContain("if (!access && !media.in_story && media.uploaded_by !== session.userId) redirect(withFlash(page, 'err', 'forbidden'))")
    // قصّة منشورة: من لا يصادق — والمكلَّف بالقصّة وحدها منهم — لا يحذف منها
    expect(remove).toContain('if (media.in_story && !access?.validator) {')
    const page = read(`${SITE}/histoire/page.tsx`)
    expect(page).toContain('{!m.in_story && (access.publisher || access.site !== null || m.uploaded_by === session.userId) && (')
  })
})

describe('القاعدة', () => {
  it('جدول المكلَّفين: مغلق على العموم، وشخصٌ مرّة واحدة في قصّة', () => {
    expect(SQL).toContain('create table site_story_members (')
    expect(SQL).toContain('primary key (project_id, user_id)')
    expect(SQL).toContain('alter table site_story_members enable row level security;')
    expect(SQL).toContain('revoke execute on all functions in schema public from public, anon, authenticated;')
  })

  it('صفة «مصوّر»: تدخل فضاء الحضائر، لا غير — وما يراه هو ما كُلّف به', () => {
    expect(SQL).toContain("('photographe', 'مصوّر', 'Photographe', 'staff', 14)")
    expect(SQL).toContain("('photographe', 'sites.work')")
    expect([...ROLE_MATRIX.photographe]).toEqual(['sites.work'])
    expect(STAFF_ROLES).toContain('photographe')
    expect(FIELD_ROLES).toContain('photographe')
  })

  it('الإشعار: من كُلّف يُشعَر (إلّا إذا كلّف نفسه)، والقائمة كاملة مع النوع الجديد', () => {
    for (const k of ['request_status', 'account', 'details_request', 'rfq', 'quote_accepted', 'quote_declined', 'order_sent', 'client_offer', 'site_need_decided', 'story_mission', ...STAFF_NOTIFICATION_KINDS.filter((x) => x !== 'staff.consultation' && x !== 'staff.site_delivery' && x !== 'staff.site_transport' && x !== 'staff.report_issue' && x !== 'staff.site_need_approved' && x !== 'staff.purchase_submitted' && x !== 'staff.purchase_validated' && x !== 'staff.invoice_recorded' && x !== 'staff.price_proposed' && x !== 'staff.material_proposed' && x !== 'staff.article_pending' && x !== 'staff.banner_pending' && x !== 'staff.model_submitted' && x !== 'staff.client_document' && x !== 'staff.estimate_validated' && x !== 'staff.metre_validated' && x !== 'staff.prospect_referred' && x !== 'staff.story_media' && x !== 'staff.site_advance_request' && x !== 'staff.site_worker_no_rate' && x !== 'staff.site_no_report'), ...PARTNER_NOTIFICATION_KINDS].filter((x) => x !== 'staff.mission' && x !== 'partner.mission')) {
      expect(SQL, k).toContain(`'${k}'`)
    }
    expect(SQL).toContain('if new.added_by is distinct from new.user_id then')
    expect(SQL).toContain("select new.user_id, 'story_mission', jsonb_build_object('ref', p.ref, 'shift', new.shift), '/admin/chantiers/' || new.project_id || '/histoire'")
    expect(SQL).toContain('create trigger site_story_members_notify_trg after insert on site_story_members')
  })
})

describe('الكلام', () => {
  it('الإشعار بلغة القارئ: الجملة، الوقت، والمرجع وحده', () => {
    const row = { id: 1, kind: 'story_mission', request_id: null, payload: { ref: 'PRJ-0001', shift: 'morning' }, link: '/admin/chantiers/abc/histoire', read_at: null, created_at: '2026-11-25T08:00:00Z' }
    const line = notificationLine(row, ar, 'ar')
    expect(line.text).toBe(`${ar.notify.kinds.story_mission} — ${ar.chantier.storyTeam.shifts.morning}`)
    expect(line.ref).toBe('PRJ-0001')
    expect(line.href).toBe('/ar/admin/chantiers/abc/histoire')
    // أيّ وقت: الجملة وحدها
    expect(notificationLine({ ...row, payload: { ref: 'PRJ-0001', shift: 'any' } }, fr, 'fr').text).toBe(fr.notify.kinds.story_mission)
  })

  it('نفس المفاتيح بالعربية والفرنسية، ولكلّ وقت اسمه', () => {
    expect(Object.keys(ar.chantier.storyTeam).sort()).toEqual(Object.keys(fr.chantier.storyTeam).sort())
    for (const dict of [ar, fr]) {
      for (const shift of STORY_SHIFTS) expect(dict.chantier.storyTeam.shifts[shift], shift).toBeTruthy()
      expect((dict.journal.actions as Record<string, string>)['story.member_add']).toBeTruthy()
      expect((dict.journal.actions as Record<string, string>)['story.member_remove']).toBeTruthy()
    }
    // لا رقم ولا كلمة لاتينية في الجمل العربية
    for (const value of Object.values(ar.chantier.storyTeam)) {
      for (const text of typeof value === 'string' ? [value] : Object.values(value)) expect(/[0-9A-Za-z]/.test(text), text).toBe(false)
    }
  })
})
