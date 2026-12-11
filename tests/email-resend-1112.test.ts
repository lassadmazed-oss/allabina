import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SENDER_NAME, emailConfig, refusalLog, refusedBeforeSending, type ApiEmailConfig } from '@/lib/email-core'

// Resend (11/12/2026، Saif: «ok lets use it now»): الإيميلات من صندوق Hostinger تطيح في الـspam. الدومين تثبّت في
// Resend (DKIM + send/rsend)، والصندوق يقعد بديل: ما دام المفتاح ما تحطّش، وكي Resend يرفض قبل ما يبعث.
// المفاتيح والكلمات هنا كاذبة: الاختبار ما يبعث شي.

const SMTP = { SMTP_HOST: 'smtp.exemple.tn', SMTP_PORT: '465', SMTP_USER: 'contact@allabina.site', SMTP_PASSWORD: 'mot-de-passe-de-test' }
const BOX = { provider: 'smtp', host: 'smtp.exemple.tn', port: 465, user: 'contact@allabina.site', password: 'mot-de-passe-de-test', from: { name: DEFAULT_SENDER_NAME, email: 'contact@allabina.site' } }

describe('الإعداد: Resend والصندوق بديل', () => {
  it('Resend بمفتاح: المرسِل عنوان الصندوق كي EMAIL_FROM فارغ، والصندوق بديل', () => {
    expect(emailConfig({ ...SMTP, EMAIL_PROVIDER: 'resend', EMAIL_API_KEY: 'cle-de-test' })).toEqual({
      provider: 'resend',
      apiKey: 'cle-de-test',
      from: { name: DEFAULT_SENDER_NAME, email: 'contact@allabina.site' },
      fallback: BOX,
    })
  })
  it('EMAIL_FROM يغلب', () => {
    expect(emailConfig({ ...SMTP, EMAIL_PROVIDER: 'resend', EMAIL_API_KEY: 'cle-de-test', EMAIL_FROM: 'اللَّبنة <contact@allabina.site>' })?.from).toEqual({ name: 'اللَّبنة', email: 'contact@allabina.site' })
  })
  it('المفتاح مازال ما تحطّش: الصندوق يكمّل يبعث', () => {
    expect(emailConfig({ ...SMTP, EMAIL_PROVIDER: 'resend' })).toEqual(BOX)
    expect(emailConfig({ ...SMTP, EMAIL_PROVIDER: 'resend', EMAIL_API_KEY: '   ' })).toEqual(BOX)
  })
  it('بلا صندوق: Resend وحدو، وبلا مرسِل ولا مفتاح ← غير مهيّأ', () => {
    const c = emailConfig({ EMAIL_PROVIDER: 'resend', EMAIL_API_KEY: 'cle-de-test', EMAIL_FROM: 'contact@allabina.site' }) as ApiEmailConfig
    expect(c.provider).toBe('resend')
    expect(c.fallback).toBeUndefined()
    expect(emailConfig({ EMAIL_PROVIDER: 'resend', EMAIL_API_KEY: 'cle-de-test' })).toBeNull()
    expect(emailConfig({ EMAIL_PROVIDER: 'resend' })).toBeNull()
  })
  it('smtp كيما قبل', () => {
    expect(emailConfig({ ...SMTP, EMAIL_PROVIDER: 'smtp', EMAIL_API_KEY: 'cle-de-test' })).toEqual(BOX)
  })
})

describe('Resend يرفض', () => {
  it('رفض قبل البعث (مفتاح، دومين، حدّ): يخرج من الصندوق؛ 5xx ولّا انقطاع: لا (تنجم تكون خرجت)', () => {
    for (const s of [401, 403, 429]) expect(refusedBeforeSending(s)).toBe(true)
    for (const s of [undefined, 400, 422, 500, 502, 503]) expect(refusedBeforeSending(s)).toBe(false)
  })
  it('سطر واضح في logs، بلا مفتاح', () => {
    const line = refusalLog('resend', 'HTTP 429: {"name":"daily_quota_exceeded"}', true)
    expect(line).toContain('[email] resend limit reached (free plan: 100/day)')
    expect(line).toContain('sent through SMTP instead')
    expect(refusalLog('resend', 'HTTP 403: domain not verified', false)).toContain('key or domain refused')
    expect(refusalLog('resend', 'HTTP 403: x', false)).not.toContain('SMTP instead')
  })
})

describe('البعث', () => {
  const src = readFileSync('lib/emails.ts', 'utf8')
  it('الصندوق في بلاصة Resend كي يرفض، والسجلّ يحفظ شكون بعث وعلاش', () => {
    expect(src).toContain('if (!refused || !config.fallback) return { ...first, via: config.provider, note: null }')
    expect(src).toContain('const second = await deliverSmtp(config.fallback, message)')
    expect(src).toContain("provider: result.via, provider_id: result.id, error: result.note")
    expect(src).toContain('console.error(refusalLog(config.provider, first.error, !!config.fallback))')
  })
  it('المفتاح ما يتكتبش في الكود', () => {
    for (const f of ['lib/emails.ts', 'lib/email-core.ts', '.env.example']) expect(readFileSync(f, 'utf8')).not.toMatch(/re_[A-Za-z0-9]{8,}/)
  })
})
