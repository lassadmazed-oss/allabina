import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * «نسيتها؟» لكلّ حساب (المدير، 10/12/2026، «SMS and Gmail don't work»): من 09/12 أغلب الحسابات — حرفاء، شركات، مهندسين —
 * تتعمل بالرقم، فإيميل الدخول متاعها اسم مستعار (phoneAlias، .invalid) والجيميل الحقيقي على الملفّ برك. الطريق كامل بقاعدة
 * مزيّفة: يكتب رقمو ولّا الجيميل → الرمز يمشي للإيميل الحقيقي متاع الملفّ (عمرو ما يمشي للاسم المستعار) → يكتب الرمز وكلمة
 * سرّ جديدة → الكلمة الجديدة تخدم في «ادخل» بالرقم وبالجيميل (loginAction الحقيقي).
 */

type Row = Record<string, unknown>
type Auth = { id: string; email: string; password: string }
const db = {
  auth: [] as Auth[],
  users: [] as Row[],
  citizens: [] as Row[],
  suppliers: [] as Row[],
  password_reset_requests: [] as Row[],
  // «ادخل» يعدّ مهام الحريف (فارغة هنا)
  user_tasks: [] as Row[],
  // الفريق بعد «ادخل» (staffStart، لوحة Prospection 10/12): العون التجاري وحدو يوصل للوحة؛ فارغة هنا ← /admin
  user_roles: [] as Row[],
  // الأجهزة المعروفة: takeBack ينساهم كي يثبت الرقم لأوّل مرّة
  citizen_devices: [] as Row[],
}
type Mail = { kind: string; to: string; citizenId: string | null; supplierId: string | null; secret: string }
const mails: Mail[] = []
const confirmed: string[] = []
let signedIn: string | null = null

// ── الرموز: نفس العقد متاع lib/account-codes.ts، في الذاكرة
type Code = { id: string; citizenId: string | null; userId: string | null; code: string; sentTo: string | null; used: boolean; at: number; purpose: 'activation' | 'reset' }
const codes: Code[] = []
let serial = 0
// ── كود SMS: خدمة في الذاكرة بدل WinSMS (lib/phone-codes.ts). التبديل مطفي افتراضياً كيما الإنتاج
let smsFlow: 'live' | 'dev' | null = null
type Sms = { id: string; phone: string; code: string; used: boolean }
const smsCodes: Sms[] = []
let smsSerial = 0
const newCode = (): string => String(10_000_000 + ++serial * 7919).slice(-8)
const latest = (pick: (c: Code) => boolean): Code | undefined => [...codes].reverse().find((c) => pick(c) && !c.used)

class Redirect extends Error {
  constructor(public url: string) {
    super(`redirect ${url}`)
  }
}

/** بانّي استعلامات PostgREST صغير: نفس الفلاتر اللي تستعملهم الأفعال */
class Q {
  private filters: ((r: Row) => boolean)[] = []
  private max = Infinity
  private mode: 'select' | 'update' | 'insert' | 'delete' = 'select'
  private patch: Row = {}
  private added: Row[] = []
  private cols = ''
  private head = false
  constructor(private table: keyof typeof db) {}
  private get rows(): Row[] {
    return db[this.table] as Row[]
  }
  select(cols = '', opts?: { head?: boolean }) {
    if (this.mode === 'select') this.cols = cols
    this.head = !!opts?.head
    return this
  }
  update(patch: Row) {
    this.mode = 'update'
    this.patch = patch
    return this
  }
  delete() {
    this.mode = 'delete'
    return this
  }
  insert(row: Row) {
    this.mode = 'insert'
    const made = this.table === 'password_reset_requests' ? { id: randomUUID(), status: 'pending', channel: 'agent', email: null, code_sent_at: null, code_sends: 0, agent_asked_at: null, created_at: new Date().toISOString(), ...row } : { id: randomUUID(), ...row }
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
  not(col: string, _op: 'is', _v: null) {
    this.filters.push((r) => r[col] !== null && r[col] !== undefined)
    return this
  }
  /** كيما PostgREST: «%» و«*» = أيّ حروف، «_» = حرف، «\» قبلهم = الحرف نفسو */
  ilike(col: string, pattern: string) {
    let re = ''
    for (let i = 0; i < pattern.length; i++) {
      const ch = pattern[i]
      if (ch === '\\' && i + 1 < pattern.length) re += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      else if (ch === '*' || ch === '%') re += '.*'
      else if (ch === '_') re += '.'
      else re += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    }
    const rx = new RegExp(`^${re}$`, 'i')
    this.filters.push((r) => rx.test(String(r[col] ?? '')))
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
    if (this.mode === 'delete') {
      const arr = this.rows
      for (let i = arr.length - 1; i >= 0; i--) if (this.filters.every((f) => f(arr[i]))) arr.splice(i, 1)
      return []
    }
    const hit = this.rows.filter((r) => this.filters.every((f) => f(r)))
    if (this.mode === 'update') {
      for (const r of hit) Object.assign(r, this.patch)
      return hit
    }
    return hit.slice(0, this.max).map((r) => this.shape(r))
  }
  /** طلب «نسيت» مع ملفّ الحريف ولغة حسابو (getResetRequest) */
  private shape(r: Row): Row {
    if (this.table !== 'password_reset_requests' || !this.cols.includes('citizens(')) return r
    const c = db.citizens.find((x) => x.id === r.citizen_id)
    const u = c ? db.users.find((x) => x.id === c.user_id) : undefined
    return { ...r, citizens: c ? { ...c, users: u ? { locale: u.locale } : null } : null }
  }
  async maybeSingle() {
    return { data: this.run()[0] ?? null, error: null }
  }
  async single() {
    const rows = this.run()
    return rows.length === 1 ? { data: rows[0], error: null } : { data: null, error: { message: 'not one row' } }
  }
  then<T>(ok: (v: { data: Row[] | null; count: number; error: null }) => T) {
    const rows = this.run()
    return Promise.resolve(ok({ data: this.head ? null : rows, count: rows.length, error: null }))
  }
}

const pending: Promise<unknown>[] = []

vi.mock('server-only', () => ({}))
vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), cache: <F,>(f: F) => f }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ host: 'www.allabina.site' }),
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
}))
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Redirect(url)
  },
}))
vi.mock('next/server', () => ({
  after: (f: () => Promise<unknown>) => {
    pending.push(Promise.resolve().then(f))
  },
}))
vi.mock('@/lib/revalidate', () => ({ revalidatePath: () => {}, revalidatePublic: () => {} }))
vi.mock('@/lib/form-limits', () => ({ takeFormSlot: async () => 'ok', keyHash: (s: string) => s, clientIpHash: async () => 'ip' }))
vi.mock('@/lib/turnstile', () => ({ humanCheck: async () => true }))
vi.mock('@/lib/board-draft', () => ({ adoptVisitorBasket: async () => 0, sendDraftWithRequest: async () => null }))
vi.mock('@/lib/citizen-devices', () => ({ deviceToken: async () => null, isKnownDevice: async () => false, rememberDevice: async () => {} }))
vi.mock('@/lib/signed-in-hint', () => ({ markSignedIn: async () => {} }))
vi.mock('@/lib/audit', () => ({ audit: async () => {} }))
vi.mock('@/lib/notify-emails', () => ({ flushNotificationEmails: async () => {} }))
vi.mock('@/lib/phone-codes', () => ({
  codeFlow: async () => smsFlow,
  requestCode: async (input: { phone: string }) => {
    if (!smsFlow) return { ok: false, error: 'code_unavailable' }
    // القاعدة تبطل أكواد الرقم اللي قبلو (keepEarlierCodes متاع نفس الطلب موش مهمّة هنا)
    for (const s of smsCodes) if (s.phone === input.phone) s.used = true
    const id = randomUUID()
    const code = String(100_000 + ++smsSerial).slice(-6)
    smsCodes.push({ id, phone: input.phone, code, used: false })
    return { ok: true, id }
  },
  getPendingCode: async (id: string) => {
    const s = smsCodes.find((x) => x.id === id)
    return s ? { id: s.id, phone: s.phone, used_at: s.used ? 'used' : null } : null
  },
  verifyCode: async (id: string, code: string) => {
    const s = smsCodes.find((x) => x.id === id && !x.used)
    if (!s || s.code !== code) return null
    s.used = true
    return { id: s.id, phone: s.phone, used_at: 'used' }
  },
  devCodeFor: async (pending: { id: string }) => smsCodes.find((x) => x.id === pending.id)?.code ?? null,
}))
vi.mock('@/lib/simulator-data', () => ({}))
vi.mock('@/lib/storage', () => ({}))
vi.mock('@/lib/large-files', () => ({}))
vi.mock('@/lib/request-answers', () => ({}))
vi.mock('@/lib/partner-confirm', () => ({
  confirmPartnerAccount: async (id: string) => {
    confirmed.push(id)
    return true
  },
}))
// «الصندوق» (outbox): كلّ إيميل خارج يتسجّل هنا، بالرمز
vi.mock('@/lib/emails', () => ({
  siteUrl: () => 'https://www.allabina.site',
  emailPartnerSignup: async () => {},
  sendSecretEmail: async (input: { kind: string; to: string; citizenId?: string | null; supplierId?: string | null; secretData: unknown }) => {
    mails.push({ kind: input.kind, to: input.to, citizenId: input.citizenId ?? null, supplierId: input.supplierId ?? null, secret: JSON.stringify(input.secretData) })
    return 'sent'
  },
}))
vi.mock('@/lib/account-codes', () => ({
  issueCode: async (citizenId: string, purpose: 'activation' | 'reset', _actor: string | null, _ttl: number, sentTo: string | null = null) => {
    for (const c of codes) if (c.citizenId === citizenId) c.used = true
    const code = newCode()
    codes.push({ id: randomUUID(), citizenId, userId: null, code, sentTo, used: false, at: Date.now(), purpose })
    return { code, expiresAt: new Date(Date.now() + 3_600_000).toISOString() }
  },
  cancelCodes: async (citizenId: string) => {
    for (const c of codes) if (c.citizenId === citizenId) c.used = true
  },
  checkCode: async (citizenId: string, code: string) => {
    const row = latest((c) => c.citizenId === citizenId)
    return row && row.code === code ? { ok: true, rowId: row.id, purpose: row.purpose, sentTo: row.sentTo } : { ok: false }
  },
  spendCode: async (rowId: string) => {
    const row = codes.find((c) => c.id === rowId && !c.used)
    if (row) row.used = true
    return Boolean(row)
  },
  issueUserCode: async (userId: string) => {
    for (const c of codes) if (c.userId === userId) c.used = true
    const code = newCode()
    codes.push({ id: randomUUID(), citizenId: null, userId, code, sentTo: null, used: false, at: Date.now(), purpose: 'reset' })
    return { code, expiresAt: new Date(Date.now() + 3_600_000).toISOString() }
  },
  cancelUserCodes: async (userId: string) => {
    for (const c of codes) if (c.userId === userId) c.used = true
  },
  recentUserCodes: async (userId: string) => {
    const mine = codes.filter((c) => c.userId === userId)
    return { count: mine.length, last: mine.length ? new Date(mine[mine.length - 1].at).toISOString() : null }
  },
  checkUserCode: async (userId: string, code: string) => {
    const row = latest((c) => c.userId === userId)
    return row && row.code === code ? row.id : null
  },
  spendUserCode: async (rowId: string) => {
    const row = codes.find((c) => c.id === rowId && !c.used)
    if (row) row.used = true
    return Boolean(row)
  },
}))
vi.mock('@/lib/supabase', () => ({
  authClient: async () => ({
    auth: {
      signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
        const u = db.auth.find((x) => x.email === email && x.password === password)
        if (u) signedIn = u.id
        return u ? { data: { user: { id: u.id } }, error: null } : { data: { user: null }, error: { code: 'invalid_credentials', message: 'Invalid login credentials' } }
      },
      signOut: async () => ({ error: null }),
    },
  }),
  sb: () => ({
    from: (t: string) => new Q(t as keyof typeof db),
    rpc: async () => ({ data: null, error: null }),
    auth: {
      admin: {
        getUserById: async (id: string) => ({ data: { user: db.auth.find((u) => u.id === id) ?? null }, error: null }),
        updateUserById: async (id: string, patch: { password?: string }) => {
          const u = db.auth.find((x) => x.id === id)
          if (u && patch.password) u.password = patch.password
          return { data: { user: u ?? null }, error: u ? null : { message: 'no user' } }
        },
      },
    },
  }),
}))

const { requestPasswordResetAction, resetByEmailAction, resetBySmsAction, redeemCodeAction } = await import('@/lib/actions/citizen-portal')
const { loginAction } = await import('@/lib/actions/auth')
const { phoneAlias } = await import('@/lib/citizens')

const settle = async () => {
  while (pending.length) await pending.shift()
}
const run = async (f: () => Promise<unknown>): Promise<string> => {
  try {
    const state = (await f()) as { error?: string } | undefined
    return `state:${state?.error ?? 'none'}`
  } catch (e) {
    if (e instanceof Redirect) return e.url
    throw e
  }
}
const formOf = (fields: Record<string, string>): FormData => {
  const f = new FormData()
  f.set('locale', 'ar')
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

/** الخطوة الأولى: الرقم ولّا الإيميل */
const ask = async (identifier: string): Promise<string> => {
  const url = await run(() => requestPasswordResetAction(formOf({ phone: identifier })))
  await settle()
  return url
}
/** «رمز على إيميلي» بعد ما كتب رقمو */
const askByEmail = async (url: string, email: string): Promise<string> => {
  const id = new URL(url, 'https://x').searchParams.get('demande') ?? ''
  const next = await run(() => resetByEmailAction(formOf({ demande: id, email })))
  await settle()
  return next
}
const redeem = (identifier: string, code: string, password: string) => run(() => redeemCodeAction({}, formOf({ phone: identifier, code, password, password2: password })))
/** «ادخل» الحقيقي: يرجّع شكون دخل (ولّا لا حدّ) */
const login = async (identifier: string, password: string): Promise<string | null> => {
  signedIn = null
  const out = await run(() => loginAction({}, formOf({ email: identifier, password })))
  return out.startsWith('state:') ? null : signedIn
}
const codeIn = (mail: Mail): string => {
  const code = codes.find((c) => mail.secret.includes(`${c.code.slice(0, 4)} ${c.code.slice(4)}`) || mail.secret.includes(c.code))
  expect(code, 'the mail carries the code').toBeTruthy()
  return (code as Code).code
}

const OLD = 'old-pass-1'
const person = (p: { id: string; kind: string; login: string; usersEmail: string | null; name: string; locale?: string }) => {
  db.auth.push({ id: p.id, email: p.login, password: OLD })
  db.users.push({ id: p.id, kind: p.kind, status: 'active', full_name: p.name, email: p.usersEmail, locale: p.locale ?? 'ar' })
}

beforeEach(() => {
  for (const k of Object.keys(db) as (keyof typeof db)[]) db[k].length = 0
  mails.length = 0
  codes.length = 0
  confirmed.length = 0
  smsFlow = null
  smsCodes.length = 0
  smsSerial = 0
  // حريف تعمل بالرقم: الدخول اسم مستعار، والجيميل على ملفّو
  person({ id: 'u-client', kind: 'citizen', login: phoneAlias('20111222'), usersEmail: phoneAlias('20111222'), name: 'Client One' })
  db.citizens.push({ id: 'c-client', user_id: 'u-client', phone: '20111222', email: 'client.one@gmail.com', full_name: 'Client One' })
  // شركة تسجّلت بالرقم: ملفّ حريف بلا إيميل، والجيميل على ملفّ الشركة
  person({ id: 'u-company', kind: 'supplier', login: phoneAlias('20333444'), usersEmail: null, name: 'Company One', locale: 'fr' })
  db.citizens.push({ id: 'c-company', user_id: 'u-company', phone: '20333444', email: null, full_name: 'Company One' })
  db.suppliers.push({ id: 's-company', user_id: 'u-company', phone: '20333444', email: 'company.one@gmail.com', email_confirmed_at: '2026-12-09T10:00:00Z' })
  // مهندس تسجّل بالإيميل: بلا ملفّ حريف، الرقم على ملفّ الشركة («74 000 000» كيما الملفّات القديمة)
  person({ id: 'u-archi', kind: 'supplier', login: 'archi.one@gmail.com', usersEmail: 'archi.one@gmail.com', name: 'Archi One' })
  db.suppliers.push({ id: 's-archi', user_id: 'u-archi', phone: '74 000 000', email: 'archi.one@gmail.com', email_confirmed_at: '2026-11-20T10:00:00Z' })
  // فريق اللّبنة بإيميلو
  person({ id: 'u-staff', kind: 'staff', login: 'staff.one@allabina.site', usersEmail: 'staff.one@allabina.site', name: 'Staff One' })
  // عضو فريق جا من حساب بالرقم: الجيميل على ملفّ الحريف متاعو
  person({ id: 'u-staff2', kind: 'staff', login: phoneAlias('20555666'), usersEmail: phoneAlias('20555666'), name: 'Staff Two' })
  db.citizens.push({ id: 'c-staff2', user_id: 'u-staff2', phone: '20555666', email: 'staff.two@gmail.com', full_name: 'Staff Two' })
})

afterEach(() => {
  // عمر الرمز ما يمشي للاسم المستعار متاع الرقم
  for (const m of mails) expect(m.to.endsWith('.invalid'), m.to).toBe(false)
})

const NEW = 'new-pass-2026'
const STAFF_NEW = 'staff-new-pass-2026'

describe('حريف (تعمل بالرقم)', () => {
  it('كتب الجيميل: الرمز على الجيميل متاع الملفّ، والكلمة الجديدة تخدم بالرقم وبالجيميل', async () => {
    expect(await ask('Client.One@Gmail.com')).toBe('/ar/citoyen/mot-de-passe?etape=code&via=compte')
    expect(mails).toHaveLength(1)
    expect(mails[0]).toMatchObject({ kind: 'notify.client', to: 'client.one@gmail.com', citizenId: 'c-client' })
    const out = await redeem('client.one@gmail.com', codeIn(mails[0]), NEW)
    expect(out).toBe('/ar/citoyen?ok=password_set')
    expect(await login('20 111 222', NEW)).toBe('u-client')
    expect(await login('client.one@gmail.com', NEW)).toBe('u-client')
    expect(await login('20111222', OLD)).toBeNull()
  })

  it('كتب الرقم ثمّ «رمز على إيميلي»: نفس النتيجة', async () => {
    const url = await ask('20 111 222')
    expect(url).toMatch(/^\/ar\/citoyen\/mot-de-passe\?demande=[0-9a-f-]{36}$/)
    expect(await askByEmail(url, 'client.one@gmail.com')).toContain('&etape=code&via=email')
    expect(mails).toHaveLength(1)
    expect(mails[0]).toMatchObject({ kind: 'notify.client', to: 'client.one@gmail.com' })
    expect(await redeem('20111222', codeIn(mails[0]), NEW)).toBe('/ar/citoyen?ok=password_set')
    expect(await login('20111222', NEW)).toBe('u-client')
    expect(await login('client.one@gmail.com', NEW)).toBe('u-client')
  })

  it('رمز غالط: لا شيء يتبدّل', async () => {
    await ask('client.one@gmail.com')
    expect(await redeem('client.one@gmail.com', '00000000', NEW)).toBe('state:account_code_invalid')
    expect(await login('20111222', OLD)).toBe('u-client')
  })
})

describe('شركة تسجّلت بالرقم (الجيميل على ملفّ الشركة برك)', () => {
  it('كتب الجيميل: الرمز على إيميل الشركة، ويدخل بالرقم وبالجيميل', async () => {
    await ask('company.one@gmail.com')
    expect(mails).toHaveLength(1)
    expect(mails[0]).toMatchObject({ kind: 'notify.partner', to: 'company.one@gmail.com', supplierId: 's-company' })
    expect(await redeem('company.one@gmail.com', codeIn(mails[0]), NEW)).toBe('/ar/fournisseur/entreprise?ok=password_set')
    expect(await login('20333444', NEW)).toBe('u-company')
    expect(await login('company.one@gmail.com', NEW)).toBe('u-company')
  })

  it('كتب الرقم: إيميل الشركة يتحسب «المسجّل» (ملفّ الحريف بلا إيميل)، والرمز يمشي', async () => {
    const url = await ask('20333444')
    await askByEmail(url, 'company.one@gmail.com')
    expect(mails).toHaveLength(1)
    expect(mails[0].to).toBe('company.one@gmail.com')
    // لصفحة الشركة، كيما كي يرجّعها بالإيميل
    expect(await redeem('20333444', codeIn(mails[0]), NEW)).toBe('/ar/fournisseur/entreprise?ok=password_set')
    expect(await login('20333444', NEW)).toBe('u-company')
    expect(await login('company.one@gmail.com', NEW)).toBe('u-company')
    // الإيميل اللي ثبت يتكتب على ملفّ الحريف اللي كان فارغ — إيميل واحد للفضاءات الكلّ
    expect(db.citizens.find((c) => c.id === 'c-company')?.email).toBe('company.one@gmail.com')
  })

  it('ملفّ الحريف عندو إيميلو: ما يتبدّلش بإيميل الشركة', async () => {
    ;(db.citizens.find((c) => c.id === 'c-company') as Row).email = 'home.one@gmail.com'
    const url = await ask('20333444')
    await askByEmail(url, 'company.one@gmail.com')
    expect(mails[0].to).toBe('company.one@gmail.com')
    expect(await redeem('20333444', codeIn(mails[0]), NEW)).toBe('/ar/fournisseur/entreprise?ok=password_set')
    expect(db.citizens.find((c) => c.id === 'c-company')?.email).toBe('home.one@gmail.com')
  })
})

describe('مهندس تسجّل بالإيميل (بلا ملفّ حريف)', () => {
  it('كتب الجيميل: يرجّع كلمتو ويدخل بالجيميل', async () => {
    await ask('archi.one@gmail.com')
    expect(mails).toHaveLength(1)
    expect(mails[0]).toMatchObject({ kind: 'notify.partner', to: 'archi.one@gmail.com', supplierId: 's-archi' })
    expect(await redeem('archi.one@gmail.com', codeIn(mails[0]), NEW)).toBe('/ar/fournisseur/entreprise?ok=password_set')
    expect(confirmed).toEqual(['s-archi'])
    expect(await login('archi.one@gmail.com', NEW)).toBe('u-archi')
  })

  it('كتب الرقم (اللي على ملفّ الشركة): طلب، الرمز على إيميل الشركة، ويكتبو مع الرقم', async () => {
    const url = await ask('74 000 000')
    expect(db.password_reset_requests).toHaveLength(1)
    expect(db.password_reset_requests[0]).toMatchObject({ phone: '74000000', citizen_id: null })
    await askByEmail(url, 'archi.one@gmail.com')
    expect(mails).toHaveLength(1)
    expect(mails[0]).toMatchObject({ kind: 'notify.partner', to: 'archi.one@gmail.com' })
    expect(await redeem('74000000', codeIn(mails[0]), NEW)).toBe('/ar/fournisseur/entreprise?ok=password_set')
    expect(await login('archi.one@gmail.com', NEW)).toBe('u-archi')
    expect(db.password_reset_requests[0].status).toBe('handled')
  })

  it('كتب الرقم وإيميل موش متاعو: لا رمز', async () => {
    const url = await ask('74000000')
    await askByEmail(url, 'someone.else@gmail.com')
    expect(mails).toHaveLength(0)
    expect(codes).toHaveLength(0)
  })
})

describe('فريق اللّبنة', () => {
  it('بإيميل الدخول: 12 حرف على الأقلّ، والرمز يقعد صالح بعد كلمة قصيرة', async () => {
    await ask('staff.one@allabina.site')
    expect(mails).toHaveLength(1)
    expect(mails[0]).toMatchObject({ kind: 'notify.team', to: 'staff.one@allabina.site', citizenId: null, supplierId: null })
    const code = codeIn(mails[0])
    expect(await redeem('staff.one@allabina.site', code, 'short-pass')).toBe('state:password_short_staff')
    expect(await redeem('staff.one@allabina.site', code, STAFF_NEW)).toBe('/ar/admin/compte?ok=password_set')
    expect(await login('staff.one@allabina.site', STAFF_NEW)).toBe('u-staff')
  })

  it('جا من حساب بالرقم: الجيميل على ملفّو يخدم، ويدخل بالرقم وبالجيميل', async () => {
    await ask('staff.two@gmail.com')
    expect(mails).toHaveLength(1)
    expect(mails[0]).toMatchObject({ kind: 'notify.team', to: 'staff.two@gmail.com' })
    expect(await redeem('staff.two@gmail.com', codeIn(mails[0]), STAFF_NEW)).toBe('/ar/admin/compte?ok=password_set')
    expect(await login('20555666', STAFF_NEW)).toBe('u-staff2')
    expect(await login('staff.two@gmail.com', STAFF_NEW)).toBe('u-staff2')
  })
})

describe('ما يتبعث شيء، ونفس الشاشة', () => {
  it('الاسم المستعار، إيميل ولّا رقم ما عندهمش حساب', async () => {
    expect(await ask(phoneAlias('20111222'))).toBe('/ar/citoyen/mot-de-passe?etape=code&via=compte')
    expect(await ask('nobody@gmail.com')).toBe('/ar/citoyen/mot-de-passe?etape=code&via=compte')
    const url = await ask('29999999')
    expect(url).toMatch(/\?demande=[0-9a-f-]{36}$/)
    await askByEmail(url, 'client.one@gmail.com')
    expect(db.password_reset_requests).toHaveLength(0)
    expect(mails).toHaveLength(0)
    // رقم ولّا إيميل بلا حساب في خطوة الرمز: نفس جواب الرمز الغالط
    expect(await redeem('29999999', '12345678', NEW)).toBe('state:account_code_invalid')
    expect(await redeem('nobody@gmail.com', '12345678', NEW)).toBe('state:account_code_invalid')
  })

  it('رقم على زوز شركات: حتّى وحدة', async () => {
    db.suppliers.push({ id: 's-x', user_id: 'u-staff', phone: '74000000', email: 'x@gmail.com', email_confirmed_at: null })
    const url = await ask('74000000')
    await askByEmail(url, 'archi.one@gmail.com')
    expect(mails).toHaveLength(0)
  })

  it('جيميل على زوز حسابات: اللي يدخل بيه يغلب', async () => {
    person({ id: 'u-twin', kind: 'citizen', login: phoneAlias('20777888'), usersEmail: null, name: 'Twin' })
    db.citizens.push({ id: 'c-twin', user_id: 'u-twin', phone: '20777888', email: 'archi.one@gmail.com', full_name: 'Twin' })
    await ask('archi.one@gmail.com')
    expect(mails).toHaveLength(1)
    expect(mails[0].supplierId).toBe('s-archi')
    expect(await redeem('archi.one@gmail.com', codeIn(mails[0]), NEW)).toBe('/ar/fournisseur/entreprise?ok=password_set')
    expect(db.auth.find((u) => u.id === 'u-twin')?.password).toBe(OLD)
  })

  it('حساب موقوف: لا رمز', async () => {
    ;(db.users.find((u) => u.id === 'u-company') as Row).status = 'suspended'
    await ask('company.one@gmail.com')
    expect(mails).toHaveLength(0)
  })
})

describe('كود SMS على نمرتي (المدير، 10/12/2026)', () => {
  beforeEach(() => {
    smsFlow = 'live'
  })

  // الطلب (ask يرجّع ?demande=…) → resetBySmsAction يبعث الكود → ?…&etape=sms&sms=<id>
  const sendSms = async (phone: string): Promise<string> => {
    const url = await ask(phone)
    const id = new URL(url, 'https://x').searchParams.get('demande') ?? ''
    const next = await run(() => resetBySmsAction(formOf({ demande: id })))
    await settle()
    return next
  }
  const smsIdOf = (url: string): string => new URL(url, 'https://x').searchParams.get('sms') ?? ''
  const smsCodeOf = (smsId: string): string => smsCodes.find((s) => s.id === smsId)?.code ?? ''
  const redeemSms = (smsId: string, phone: string, code: string, password: string, password2 = password) => run(() => redeemCodeAction({}, formOf({ phone, code, password, password2, sms: smsId })))

  it('حريف تعمل بالرقم: ترجّع كلمتها بالكود، الإيميل يتنحّى أوّل مرّة، وتدخل بالرقم', async () => {
    const url = await sendSms('20 111 222')
    expect(url).toContain('&etape=sms&')
    const smsId = smsIdOf(url)
    expect(smsCodeOf(smsId)).toHaveLength(6)
    // أوّل تثبيت للرقم: takeBack ينحّي الإيميل المكتوب، والرسالة welcome_email_removed
    expect(await redeemSms(smsId, '20111222', smsCodeOf(smsId), NEW)).toBe('/ar/citoyen?ok=welcome_email_removed')
    expect(db.citizens.find((c) => c.id === 'c-client')?.email).toBeNull()
    expect(await login('20111222', NEW)).toBe('u-client')
    expect(await login('20111222', OLD)).toBeNull()
  })

  it('رقم ثبت قبل: الكلمة تتبدّل بلا ما يتنحّى الإيميل', async () => {
    ;(db.citizens.find((c) => c.id === 'c-client') as Row).phone_verified_at = '2026-12-01T10:00:00Z'
    const url = await sendSms('20111222')
    const smsId = smsIdOf(url)
    expect(await redeemSms(smsId, '20111222', smsCodeOf(smsId), NEW)).toBe('/ar/citoyen?ok=password_set')
    expect(db.citizens.find((c) => c.id === 'c-client')?.email).toBe('client.one@gmail.com')
    expect(await login('20111222', NEW)).toBe('u-client')
  })

  it('شركة تسجّلت بالرقم: ترجّع كلمتها بالكود وتدخل لصفحة الشركة', async () => {
    const url = await sendSms('20 333 444')
    const smsId = smsIdOf(url)
    expect(await redeemSms(smsId, '20333444', smsCodeOf(smsId), NEW)).toBe('/ar/fournisseur/entreprise?ok=password_set')
    expect(await login('20333444', NEW)).toBe('u-company')
  })

  it('فريق اللّبنة: لا كود على رقمو، حتّى لو مكتوب في ملفّو', async () => {
    const url = await sendSms('20 555 666')
    // ما خرج حتّى كود (رقم متاع حساب يدخل كفريق)، ونفس الشاشة بمعرّف عشوائي
    expect(smsCodes).toHaveLength(0)
    expect(await redeemSms(smsIdOf(url), '20555666', '123456', STAFF_NEW)).toBe('state:account_code_invalid')
    expect(await login('20555666', OLD)).toBe('u-staff2')
  })

  it('حساب يدخل بالإيميل ورقمو على ملفّ الشركة برك: لا كود بالـSMS', async () => {
    const url = await sendSms('74 000 000')
    expect(smsCodes).toHaveLength(0)
    expect(await redeemSms(smsIdOf(url), '74000000', '123456', NEW)).toBe('state:account_code_invalid')
    expect(await login('archi.one@gmail.com', OLD)).toBe('u-archi')
  })

  it('رقم بلا حساب: نفس الشاشة، لا كود، ورمز غالط عند الفتح', async () => {
    const url = await sendSms('29 999 999')
    expect(url).toContain('&etape=sms&')
    expect(smsCodes).toHaveLength(0)
    expect(await redeemSms(smsIdOf(url), '29999999', '123456', NEW)).toBe('state:account_code_invalid')
  })

  it('كود غالط: لا شيء يتبدّل، والرقم ما يثبتش', async () => {
    const url = await sendSms('20111222')
    expect(await redeemSms(smsIdOf(url), '20111222', '000000', NEW)).toBe('state:account_code_invalid')
    expect(db.citizens.find((c) => c.id === 'c-client')?.phone_verified_at).toBeUndefined()
    expect(await login('20111222', OLD)).toBe('u-client')
  })

  it('الكلمة تتفحّص قبل الكود: كلمة قصيرة ما تحرقش الكود', async () => {
    const url = await sendSms('20111222')
    const smsId = smsIdOf(url)
    const code = smsCodeOf(smsId)
    expect(await redeemSms(smsId, '20111222', code, 'short')).toBe('state:password_short')
    // نفس الكود مازال صالح: بكلمة صحيحة ينجح
    expect(await redeemSms(smsId, '20111222', code, NEW)).toBe('/ar/citoyen?ok=welcome_email_removed')
    expect(await login('20111222', NEW)).toBe('u-client')
  })
})
