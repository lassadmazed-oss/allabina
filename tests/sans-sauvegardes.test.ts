import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (p: string) => readFileSync(p, 'utf8')
const SQL = read('supabase/migrations/20270327090000_sans_sauvegardes.sql')
const code = SQL.replace(/--.*$/gm, '').trim()

/**
 * أوديت 05/12/2026 العشية، المشكل 10 — صاحب المشروع: «امسح جداول النسخ القديمة، سجل وانشر».
 * الترحيل يمسح الجداول الثلاثة برك، ومن غير ما يجرّ معاه حاجة أخرى.
 */
describe('مسح جداول النسخ القديمة', () => {
  it('ثلاثة أسطر drop برك، كلّ واحد بـ restrict، وحتّى حاجة أخرى', () => {
    const lines = code.split('\n').filter(Boolean)
    expect(lines).toEqual([
      'drop table if exists sauvegarde_metiers restrict;',
      'drop table if exists sauvegarde_packs_trades restrict;',
      'drop table if exists sauvegarde_prospects_statuts restrict;',
    ])
    expect(code).not.toMatch(/cascade|truncate|delete|update|alter|public/i)
  })

  it('الثلاثة هوما اللي تعملو كنسخ في ترحيلات قديمة، وحتّى كود ما يقراهم', () => {
    expect(read('supabase/migrations/20261230090000_sans_metiers.sql')).toContain('create table sauvegarde_metiers as')
    expect(read('supabase/migrations/20261230090000_sans_metiers.sql')).toContain('create table sauvegarde_packs_trades as')
    expect(read('supabase/migrations/20270108120000_crm_partenaires.sql')).toContain('create table sauvegarde_prospects_statuts as')
    const scan = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? scan(`${dir}/${e.name}`) : /\.(ts|tsx|mjs)$/.test(e.name) ? [`${dir}/${e.name}`] : []))
    for (const f of ['lib', 'app', 'components'].flatMap(scan)) expect(read(f), f).not.toContain('sauvegarde_')
  })

  it('رقمو بعد ترحيل «شركاء اللّبنة» (20270326)', () => {
    const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()
    const mine = files.indexOf('20270327090000_sans_sauvegardes.sql')
    expect(mine).toBeGreaterThan(0)
    expect(files[mine - 1]).toBe('20270326090000_shuraka.sql')
  })
})
