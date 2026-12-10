import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * «الجيميل ما يخدمش» (صاحب المشروع، 10/12/2026): الحساب اللي تعمل بالرقم إيميل دخولو اسم مستعار (phoneAlias)،
 * والجيميل مكتوب على الملفّ برك — «ادخل بالإيميل» كان يقول «غالط» ديما. loginAction يلقى الحساب من إيميل الملفّ
 * (حريف ولّا شركة) ويجرّب كلمة السرّ عليه. الشخص الواحد = إيميل واحد لفضاءاتو الكلّ.
 */

type User = { id: string; email: string; password: string }
const db = {
  auth: [] as User[],
  citizens: [] as { id: string; user_id: string; email: string | null; phone?: string }[],
  suppliers: [] as { id: string; user_id: string; email: string | null; email_confirmed_at: string | null; phone?: string }[],
  users: {} as Record<string, { kind: string; status: string; email?: string }>,
}
const tries: string[] = []

class Redirect extends Error {
  constructor(public url: string) {
    super(`redirect ${url}`)
  }
}

type Row = Record<string, unknown>
class Q {
  private filters: ((r: Row) => boolean)[] = []
  private max = Infinity
  private head = false
  constructor(private rows: Row[], opts?: { head?: boolean }) {
    this.head = !!opts?.head
  }
  eq(col: string, v: unknown) {
    this.filters.push((r) => r[col] === v)
    return this
  }
  /** كيما PostgREST: «*» و«%» = أيّ حروف، «_» = حرف واحد، «\» قبلهم = الحرف نفسو */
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
  in(col: string, vals: unknown[]) {
    this.filters.push((r) => vals.includes(r[col]))
    return this
  }
  not(col: string, _op: string, _v: null) {
    this.filters.push((r) => r[col] !== null && r[col] !== undefined)
    return this
  }
  limit(n: number) {
    this.max = n
    return this
  }
  private result() {
    return this.rows.filter((r) => this.filters.every((f) => f(r))).slice(0, this.max)
  }
  async maybeSingle() {
    return { data: this.result()[0] ?? null, error: null }
  }
  then<T>(ok: (v: { data: Row[] | null; count: number | null; error: null }) => T) {
    const rows = this.result()
    return Promise.resolve(ok({ data: this.head ? null : rows, count: rows.length, error: null }))
  }
}

const tableRows = (t: string): Row[] =>
  t === 'citizens' ? db.citizens : t === 'suppliers' ? db.suppliers : t === 'users' ? Object.entries(db.users).map(([id, u]) => ({ id, ...u })) : []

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
vi.mock('@/lib/form-limits', () => ({ takeFormSlot: async () => 'ok', keyHash: (s: string) => s, clientIpHash: async () => 'ip' }))
vi.mock('@/lib/board-draft', () => ({ adoptVisitorBasket: async () => 0 }))
vi.mock('@/lib/citizen-devices', () => ({ rememberDevice: async () => {} }))
vi.mock('@/lib/emails', () => ({ emailPartnerSignup: async () => {}, siteUrl: () => 'https://www.allabina.site' }))
vi.mock('@/lib/audit', () => ({ audit: async () => {} }))
vi.mock('@/lib/supabase', () => ({
  authClient: async () => ({
    auth: {
      signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
        tries.push(email)
        const u = db.auth.find((x) => x.email === email && x.password === password)
        return u ? { data: { user: { id: u.id } }, error: null } : { data: { user: null }, error: { code: 'invalid_credentials', message: 'Invalid login credentials' } }
      },
      signOut: async () => ({ error: null }),
    },
  }),
  sb: () => ({
    from: (t: string) => ({ select: (_c?: string, o?: { head?: boolean }) => new Q(tableRows(t), o) }),
    auth: { admin: { getUserById: async (id: string) => ({ data: { user: db.auth.find((u) => u.id === id) ?? null }, error: null }) } },
  }),
}))

const { loginAction } = await import('@/lib/actions/auth')
const { phoneAlias } = await import('@/lib/citizens')

const login = async (email: string, password: string): Promise<string> => {
  const form = new FormData()
  form.set('locale', 'ar')
  form.set('email', email)
  form.set('password', password)
  try {
    const state = await loginAction({}, form)
    return `state:${state.error ?? 'none'}`
  } catch (e) {
    if (e instanceof Redirect) return e.url
    throw e
  }
}

beforeEach(() => {
  tries.length = 0
  db.auth = [
    { id: 'u-client', email: phoneAlias('98124111'), password: 'secret123' },
    { id: 'u-staff', email: 'equipe@allabina.site', password: 'staffpass1' },
    { id: 'u-company', email: phoneAlias('22333444'), password: 'company99' },
  ]
  db.citizens = [{ id: 'c1', user_id: 'u-client', email: 'safwen.test@gmail.com' }]
  db.suppliers = [{ id: 's1', user_id: 'u-company', email: 'Atelier_Nour@Gmail.com', email_confirmed_at: '2026-12-09T10:00:00Z' }]
  db.users = { 'u-client': { kind: 'citizen', status: 'active' }, 'u-staff': { kind: 'staff', status: 'active' }, 'u-company': { kind: 'supplier', status: 'active' } }
})

describe('ادخل بالجيميل — الحساب اللي تعمل بالرقم', () => {
  it('الجيميل المكتوب على ملفّ الحريف + كلمة السرّ الصحيحة ← يدخل', async () => {
    expect(await login('Safwen.Test@gmail.com ', 'secret123')).toBe('/ar/citoyen')
    // جرّب الإيميل كيما هو، ومن بعد إيميل الدخول متاع الحساب (الاسم المستعار)
    expect(tries).toEqual(['safwen.test@gmail.com', phoneAlias('98124111')])
  })

  it('الشركة: نفس الشيء من إيميل الشركة، والحروف الكبيرة و«_» ما يغلطوش', async () => {
    expect(await login('atelier_nour@gmail.com', 'company99')).toBe('/ar/fournisseur')
  })

  it('كلمة سرّ غالطة ← «غالط»، كيما قبل (ما نقولوش إذا الإيميل موجود)', async () => {
    expect(await login('safwen.test@gmail.com', 'wrongpass1')).toBe('state:wrong')
    expect(await login('nobody@gmail.com', 'secret123')).toBe('state:wrong')
  })

  it('«_» و«*» في الإيميل يتقراو حرفياً: ما يلقاش حساب آخر', async () => {
    expect(await login('atelierxnour@gmail.com', 'company99')).toBe('state:wrong')
    expect(await login('atelier*@gmail.com', 'company99')).toBe('state:wrong')
    expect(await login('*@gmail.com', 'secret123')).toBe('state:wrong')
  })

  it('كلمة سرّ غالطة: 3 محاولات عند خادم التوثيق على الأكثر', async () => {
    db.auth.push({ id: 'u-2', email: phoneAlias('55666777'), password: 'x2pass000' }, { id: 'u-3', email: phoneAlias('55666778'), password: 'x3pass000' })
    db.citizens.push({ id: 'c2', user_id: 'u-2', email: 'safwen.test@gmail.com' }, { id: 'c3', user_id: 'u-3', email: 'safwen.test@gmail.com' })
    db.users['u-2'] = db.users['u-3'] = { kind: 'citizen', status: 'active' }
    expect(await login('safwen.test@gmail.com', 'nope00000')).toBe('state:wrong')
    expect(tries.length).toBeLessThanOrEqual(3)
  })

  it('الفريق (إيميل دخول حقيقي) والدخول بالرقم ما تبدّلوش', async () => {
    expect(await login('equipe@allabina.site', 'staffpass1')).toBe('/ar/admin')
    expect(tries).toEqual(['equipe@allabina.site'])
    tries.length = 0
    expect(await login('98 124 111', 'secret123')).toBe('/ar/citoyen')
    expect(tries).toEqual([phoneAlias('98124111')])
  })

  it('شركة ولّا مهندس تسجّل بالإيميل يدخل بالرقم المكتوب على ملفّ شركتو', async () => {
    db.auth.push({ id: 'u-archi', email: 'archi.studio@gmail.com', password: 'archipass1' })
    db.suppliers.push({ id: 's3', user_id: 'u-archi', email: 'archi.studio@gmail.com', email_confirmed_at: '2026-12-01T10:00:00Z', phone: '74 000 000' })
    db.users['u-archi'] = { kind: 'supplier', status: 'active', email: 'archi.studio@gmail.com' }
    expect(await login('74 000 000', 'archipass1')).toBe('/ar/fournisseur')
    expect(tries).toEqual([phoneAlias('74000000'), 'archi.studio@gmail.com'])
    expect(await login('74000000', 'wrongpass1')).toBe('state:wrong')
  })

  it('الشخص الواحد = إيميل واحد: نفس الجيميل على حسابين، كلمة السرّ تختار', async () => {
    db.suppliers.push({ id: 's2', user_id: 'u-client', email: 'safwen.test@gmail.com', email_confirmed_at: '2026-12-10T10:00:00Z' })
    db.auth.push({ id: 'u-other', email: phoneAlias('55666777'), password: 'otherpass1' })
    db.citizens.push({ id: 'c2', user_id: 'u-other', email: 'safwen.test@gmail.com' })
    db.users['u-other'] = { kind: 'citizen', status: 'active' }
    expect(await login('safwen.test@gmail.com', 'otherpass1')).toBe('/ar/citoyen')
  })
})
