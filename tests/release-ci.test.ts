import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkMode, pendingMigrations } from '../scripts/check-migrations.mjs'
import { reachesSite, routeProblems, tagName } from '../scripts/release-ci.mjs'

/** النشر التلقائي (08/12/2026): كلّ push لـ v1 ينشر، إلّا كي يلزم يوقف (scripts/release-ci.mjs) */
describe('النشر التلقائي', () => {
  it('الوثائق والاختبارات وأندرويد ما يستاهلوش نشر؛ الكود والترحيلات والملفّات العمومية يستاهلو', () => {
    for (const file of ['docs/PLAN.md', 'tests/x.test.ts', 'README.md', '.github/workflows/deploy.yml', 'android/app/build.gradle', 'demo-videos/a.mp4', '.claude/launch.json']) {
      expect(reachesSite(file), file).toBe(false)
    }
    for (const file of ['app/[locale]/page.tsx', 'lib/x.ts', 'public/app/allabina.apk', 'supabase/migrations/20270410090000_x.sql', 'scripts/warm-pages.mjs', 'package.json', 'content/x.md', 'vercel.json']) {
      expect(reachesSite(file), file).toBe(true)
    }
  })

  it('صفحة كانت تخدم وولّات غلطة توقف التبديل؛ نفس التحويل ولّا صفحة جديدة لا', () => {
    expect(routeProblems([{ live: 200, fresh: 200 }, { live: 307, fresh: 307 }, { live: 404, fresh: 200 }, { live: 200, fresh: 308 }])).toEqual([])
    expect(routeProblems([{ live: 200, fresh: 500 }])).toHaveLength(1)
    expect(routeProblems([{ live: 200, fresh: 404 }])).toHaveLength(1)
    expect(routeProblems([{ live: 307, fresh: 401 }])).toHaveLength(1)
    expect(routeProblems([{ live: 404, fresh: 0 }])).toHaveLength(1)
  })

  it('التاق بتوقيت تونس، كيما النشر اليدوي', () => {
    expect(tagName(new Date('2026-12-08T18:58:00Z'))).toBe('prod/2026-12-08-1958')
    expect(tagName(new Date('2026-12-31T23:30:00Z'))).toBe('prod/2027-01-01-0030')
  })

  it('ينشر كلّ push لـ v1 برك، بعد الاختبارات، نشرة وحدة في المرّة، والتوكن سرّ', () => {
    const yml = readFileSync('.github/workflows/deploy.yml', 'utf8')
    expect(yml).toMatch(/push:\s*\n\s*branches: \[v1\]/)
    expect(yml).not.toMatch(/\bmain\b/)
    expect(yml).toContain('needs: test')
    expect(yml).toContain('cancel-in-progress: false')
    expect(yml).toContain('VERCEL_TOKEN: ${{ secrets.VERCEL_TOKEN }}')
    expect(yml).toContain('run: node scripts/release-ci.mjs')
  })
})

describe('ترحيلة قبل كودها: بناية الإنتاج توقف', () => {
  it('ترحيلة ما تطبّقتش توقف، حتّى كي تكون أقدم من آخر وحدة مطبّقة', () => {
    const files = ['20270101000000_a.sql', '20270102000000_b.sql', '20270103000000_c.sql', 'README.md']
    expect(pendingMigrations(files, ['20270101000000', '20270103000000'])).toEqual(['20270102000000_b.sql'])
    expect(pendingMigrations(files, ['20270101000000', '20270102000000', '20270103000000'])).toEqual([])
  })

  it('بناية الإنتاج على Vercel برك؛ المحلّية والـpreview لا؛ وباب الطوارئ بالاسم', () => {
    expect(checkMode({ VERCEL_ENV: 'production' })).toBe('check')
    expect(checkMode({ VERCEL_ENV: 'preview' })).toBe('skip')
    expect(checkMode({})).toBe('skip')
    expect(checkMode({ VERCEL_ENV: 'production', SKIP_MIGRATION_CHECK: '1' })).toBe('bypass')
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: { build: string } }
    expect(pkg.scripts.build).toContain('node scripts/check-migrations.mjs && next build')
  })
})
