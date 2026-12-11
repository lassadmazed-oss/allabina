import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ResetRequest } from '@/lib/reset-flow'

/**
 * تكملة استرجاع كلمة السرّ #5 (المدير، 11/12/2026، «agent calls me»): شريك يدخل بالإيميل، بلا ملفّ حريف، ولا يصل
 * لإيميله — العون يفتح ملفّ الشركة، يتثبّت منه بالتليفون، ثمّ يبعث رمزاً على إيميل حسابه بضغطة (issuePartnerCodeAction).
 * وطلب «يكلّمني عون» متاع شريكٍ كهذا يوصل لفريق الشركاء بدل أن يُهمَل (askAgent). الطريق كامل بقاعدة مزيّفة.
 *
 * الحرّاس المفحوصون هنا:
 * - صلاحية suppliers.approve (requireStaff)؛
 * - تثبّتٌ صريح بالتليفون (confirmed) قبل أيّ بعث — لا رمز يخرج بلا مكالمة؛
 * - لا يُبعَث إلّا لعنوانٍ مكتوبٍ على الحساب نفسه (لا تحويل الدخول لبريد غريب)؛
 * - askAgent: شركة واحدة معروفة بالرقم ← فريق الشركاء؛ رقم مجهول ← لا أحد يُبلَّغ، ولا مطالبة.
 */

type Row = Record<string, unknown>
const db = {
  users: [] as Row[],
  citizens: [] as Row[],
  suppliers: [] as Row[],
  password_reset_requests: [] as Row[],
}
type Mail = { kind: string; to: string; supplierId: string | null; secret: string }
const mails: Mail[] = []
type Code = { id: string; userId: string; code: string; used: boolean; at: number }
const codes: Code[] = []
let serial = 0
type Audit = { action: string; entity: string; id: string; meta: unknown }
const audits: Audit[] = []
type Rpc = { name: string; args: Record<string, unknown> }
const rpcs: Rpc[] = []
let actorPerms = new Set<string>(['suppliers.approve'])
// معرّفات الشركات uuid حقيقيّة (isUuid يرفض سواها)
const ARCHI = '11111111-1111-1111-1111-111111111111'
const NOACC = '22222222-2222-2222-2222-222222222222'
const ARCHI2 = '33333333-3333-3333-3333-333333333333'

class Redirect extends Error {
  constructor(public url: string) {
    super(`redirect ${url}`)
  }
}

/** بانّي استعلامات PostgREST صغير — نفس فلاتر الأفعال */
class Q {
  private filters: ((r: Row) => boolean)[] = []
  private max = Infinity
  private mode: 'select' | 'update' | 'insert' = 'select'
  private patch: Row = {}
  private added: Row[] = []
  constructor(private table: keyof typeof db) {}
  private get rows(): Row[] {
    return db[this.table] as Row[]
  }
  select() {
    return this
  }
  update(patch: Row) {
    this.mode = 'update'
    this.patch = patch
    return this
  }
  insert(row: Row) {
    this.mode = 'insert'
    const made = { id: randomUUID(), ...row }
    this.rows.push(made)
    this.added = [made]
    return this
  }
  eq(col: string, v: unknown) {
    this.filters.push((r) => r[col] === v)
    return this
  }
  in(col: string, vs: unknown[]) {
    this.filters.push((r) => vs.includes(r[col]))
    return this
  }
  is(col: string, v: null) {
    this.filters.push((r) => (r[col] ?? null) === v)
    return this
  }
  not(_col: string, _op: 'is', _v: null) {
    this.filters.push((r) => r[_col] !== null && r[_col] !== undefined)
    return this
  }
  order() {
    return this
  }
  limit(n: number) {
    this.max = n
    return this
  }
  private run(): Row[] {
    if (this.mode === 'insert') return this.added
    const hit = this.rows.filter((r) => this.filters.every((f) => f(r)))
    if (this.mode === 'update') {
      for (const r of hit) Object.assign(r, this.patch)
      return hit
    }
    return hit.slice(0, this.max)
  }
  async maybeSingle() {
    return { data: this.run()[0] ?? null, error: null }
  }
  async single() {
    const rows = this.run()
    return rows.length === 1 ? { data: rows[0], error: null } : { data: null, error: { message: 'not one row' } }
  }
  then<T>(ok: (v: { data: Row[] | null; error: null }) => T) {
    return Promise.resolve(ok({ data: this.run(), error: null }))
  }
}

vi.mock('server-only', () => ({}))
vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), cache: <F,>(f: F) => f }))
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Redirect(url)
  },
}))
vi.mock('@/lib/revalidate', () => ({ revalidatePath: () => {}, revalidatePublic: () => {} }))
vi.mock('@/lib/audit', () => ({
  audit: async (actor: { userId: string }, action: string, entity: string, id: string, meta?: unknown) => {
    audits.push({ action, entity, id, meta })
  },
}))
// الهويّة: عون معه الصلاحية (actorPerms) — ناقصة = تحويل كيما requireStaff الحقيقي
vi.mock('@/lib/auth', () => ({
  requireStaff: async (_locale: string, perm?: string) => {
    if (perm && !actorPerms.has(perm)) throw new Redirect('/ar/admin')
    return { userId: 'u-staff', permissions: actorPerms }
  },
  ownCompany: () => false,
}))
// الصندوق: كلّ إيميل خارج يتسجّل بالرمز
vi.mock('@/lib/emails', () => ({
  siteUrl: () => 'https://www.allabina.site',
  emailPartnerActivated: async () => {},
  sendSecretEmail: async (input: { kind: string; to: string; supplierId?: string | null; secretData: unknown }) => {
    mails.push({ kind: input.kind, to: input.to, supplierId: input.supplierId ?? null, secret: JSON.stringify(input.secretData) })
    return 'sent'
  },
}))
vi.mock('@/lib/account-codes', () => ({
  issueUserCode: async (userId: string) => {
    for (const c of codes) if (c.userId === userId) c.used = true
    const code = String(10_000_000 + ++serial * 7919).slice(-8)
    codes.push({ id: randomUUID(), userId, code, used: false, at: Date.now() })
    return { code, expiresAt: new Date(Date.now() + 3_600_000).toISOString() }
  },
  cancelUserCodes: async (userId: string) => {
    for (const c of codes) if (c.userId === userId) c.used = true
  },
  recentUserCodes: async (userId: string) => {
    const mine = codes.filter((c) => c.userId === userId)
    return { count: mine.length, last: mine.length ? new Date(mine[mine.length - 1].at).toISOString() : null }
  },
}))
// أوراق suppliers.ts اللي ما نفحصوهمش هنا
vi.mock('@/lib/supplier-scope', () => ({ removeZone: async () => {}, replaceCategories: async () => {}, saveZone: async () => {} }))
vi.mock('@/lib/french-text', () => ({ partnerFrenchFrom: () => ({}) }))
vi.mock('@/lib/notify-user', () => ({ notifyUser: async () => {} }))
vi.mock('@/lib/notifications', () => ({ partnerRejectedPayload: () => ({}) }))
vi.mock('@/lib/partner-confirm', () => ({ confirmPartnerAccount: async () => true }))
vi.mock('@/lib/shuraka', () => ({ parsePin: () => 'invalid' }))
vi.mock('@/lib/supabase', () => ({
  sb: () => ({
    from: (t: string) => new Q(t as keyof typeof db),
    rpc: async (name: string, args: Record<string, unknown>) => {
      rpcs.push({ name, args })
      return { data: null, error: null }
    },
  }),
}))

const { issuePartnerCodeAction } = await import('@/lib/actions/suppliers')
const { askAgent } = await import('@/lib/reset-flow')

const run = async (f: () => Promise<unknown>): Promise<string> => {
  try {
    await f()
    return 'no-redirect'
  } catch (e) {
    if (e instanceof Redirect) return e.url
    throw e
  }
}
const form = (fields: Record<string, string>): FormData => {
  const f = new FormData()
  f.set('locale', 'ar')
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}
const flashErr = (url: string): string | null => new URL(url, 'https://x').searchParams.get('err')
const flashOk = (url: string): string | null => new URL(url, 'https://x').searchParams.get('ok')

const requestRow = (over: Partial<Row> = {}): ResetRequest => {
  const id = randomUUID()
  db.password_reset_requests.push({ id, phone: '74000000', status: 'pending', citizen_id: null, agent_asked_at: null, created_at: new Date().toISOString(), ...over })
  return { id, phone: '74000000', status: 'pending', channel: 'agent', email: null, code_sent_at: null, code_sends: 0, agent_asked_at: null, created_at: new Date().toISOString(), citizen: null, ...(over as object) } as ResetRequest
}

beforeEach(() => {
  for (const k of Object.keys(db) as (keyof typeof db)[]) db[k].length = 0
  mails.length = 0
  codes.length = 0
  audits.length = 0
  rpcs.length = 0
  serial = 0
  actorPerms = new Set(['suppliers.approve'])
  // مهندس يدخل بالإيميل، بلا ملفّ حريف — الرقم على ملفّ الشركة («74 000 000» كيما الملفّات القديمة)
  db.users.push({ id: 'u-archi', kind: 'supplier', status: 'active', full_name: 'Archi One', email: 'archi.one@gmail.com', locale: 'ar' })
  db.suppliers.push({ id: ARCHI, user_id: 'u-archi', phone: '74 000 000', email: 'archi.one@gmail.com' })
  // ملفّ شركة بلا حساب (أضافته الإدارة)
  db.suppliers.push({ id: NOACC, user_id: null, phone: '71000000', email: null })
})

describe('العون يبعث رمز استرجاع الدخول لشريك (issuePartnerCodeAction)', () => {
  const EMAIL = 'archi.one@gmail.com'

  it('بلا صلاحية suppliers.approve: محظور، ولا رمز يخرج', async () => {
    actorPerms = new Set()
    const url = await run(() => issuePartnerCodeAction(form({ supplier_id: ARCHI, email: EMAIL, confirmed: 'on' })))
    expect(url).toBe('/ar/admin')
    expect(mails).toHaveLength(0)
  })

  it('ملفّ بلا حساب: no_account، ولا رمز', async () => {
    const url = await run(() => issuePartnerCodeAction(form({ supplier_id: NOACC, email: 'x@y.com', confirmed: 'on' })))
    expect(flashErr(url)).toBe('no_account')
    expect(mails).toHaveLength(0)
  })

  it('بلا تثبّت بالتليفون (confirmed): reset_confirm_call، ولا رمز', async () => {
    const url = await run(() => issuePartnerCodeAction(form({ supplier_id: ARCHI, email: EMAIL })))
    expect(flashErr(url)).toBe('reset_confirm_call')
    expect(mails).toHaveLength(0)
  })

  it('عنوان غريب (موش مكتوب على الحساب): reset_email_changed، ولا رمز', async () => {
    const url = await run(() => issuePartnerCodeAction(form({ supplier_id: ARCHI, email: 'attacker@evil.com', confirmed: 'on' })))
    expect(flashErr(url)).toBe('reset_email_changed')
    expect(mails).toHaveLength(0)
  })

  it('الطريق الكامل: الرمز لإيميل الحساب، تدقيقٌ بعنوانٍ مخفيّ، والطلب يتسكّر', async () => {
    db.password_reset_requests.push({ id: 'req-archi', phone: '74 000 000', status: 'pending', citizen_id: null })
    const url = await run(() => issuePartnerCodeAction(form({ supplier_id: ARCHI, email: EMAIL, confirmed: 'on' })))
    expect(flashOk(url)).toBe('reset_code_emailed')
    // رمزٌ واحد لإيميل الشركة، بصفة شريك
    expect(mails).toHaveLength(1)
    expect(mails[0]).toMatchObject({ kind: 'notify.partner', to: EMAIL, supplierId: ARCHI })
    // الرمز لا يمشي لاسم مستعار، ولا لبريد غريب
    expect(mails[0].to).not.toContain('.invalid')
    // تدقيقٌ بالعنوان مخفيّ الوسط (موش كامل)
    const audit = audits.find((a) => a.action === 'supplier.reset_code_emailed')
    expect(audit).toBeTruthy()
    expect(JSON.stringify(audit?.meta)).not.toContain(EMAIL)
    // طلب «نسيت» على رقم الشركة تسكّر
    expect(db.password_reset_requests.find((r) => r.id === 'req-archi')?.status).toBe('handled')
  })

  it('لا يبعث لإيميل غيره مكتوب على حساب آخر', async () => {
    // شركة أخرى بإيميل آخر — ما ينفعش نبعثولو للـarchi
    db.users.push({ id: 'u-other', kind: 'supplier', status: 'active', full_name: 'Other', email: 'other@gmail.com', locale: 'ar' })
    const url = await run(() => issuePartnerCodeAction(form({ supplier_id: ARCHI, email: 'other@gmail.com', confirmed: 'on' })))
    expect(flashErr(url)).toBe('reset_email_changed')
    expect(mails).toHaveLength(0)
  })
})

describe('طلب «يكلّمني عون» لشريك يدخل بالإيميل (askAgent)', () => {
  it('شركة واحدة معروفة بالرقم: فريق الشركاء يُبلَّغ، والرابط لملفّ الشركة', async () => {
    const req = requestRow({ phone: '74000000' })
    await askAgent(req)
    const notify = rpcs.find((r) => r.name === 'notify_staff')
    expect(notify?.args.p_permission).toBe('suppliers.approve')
    expect(notify?.args.p_kind).toBe('staff.password_reset')
    expect(notify?.args.p_link).toBe(`/admin/fournisseurs/${ARCHI}#account-reset`)
    const queue = rpcs.find((r) => r.name === 'queue_email')
    expect(queue?.args.p_supplier).toBe(ARCHI)
    // المطالبة: مرّة واحدة
    expect(db.password_reset_requests.find((r) => r.id === req.id)?.agent_asked_at).toBeTruthy()
  })

  it('رقم مجهول (لا حريف ولا شركة): لا أحد يُبلَّغ، ولا مطالبة', async () => {
    const req = requestRow({ phone: '55000000' })
    await askAgent(req)
    expect(rpcs).toHaveLength(0)
    expect(db.password_reset_requests.find((r) => r.id === req.id)?.agent_asked_at ?? null).toBeNull()
  })

  it('طُلب من قبل (agent_asked_at): لا شيء يتكرّر', async () => {
    const req = requestRow({ phone: '74000000', agent_asked_at: '2026-12-11T09:00:00Z' })
    await askAgent({ ...req, agent_asked_at: '2026-12-11T09:00:00Z' })
    expect(rpcs).toHaveLength(0)
  })

  it('رقمان لشركتين (مبهم): لا أحد يُبلَّغ', async () => {
    db.users.push({ id: 'u-archi2', kind: 'supplier', status: 'active', full_name: 'Archi Two', email: 'a2@gmail.com', locale: 'ar' })
    db.suppliers.push({ id: ARCHI2, user_id: 'u-archi2', phone: '74000000', email: 'a2@gmail.com' })
    const req = requestRow({ phone: '74000000' })
    await askAgent(req)
    expect(rpcs).toHaveLength(0)
  })
})
