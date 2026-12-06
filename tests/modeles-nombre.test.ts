import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * سيف، 30/11/2026: «خلّي عدد النماذج في الصفحة الأولى يتبدّل من الإدارة». الصفحة الأولى كانت تدوّر النماذج المنشورة
 * الكلّ، والمعرض «آخر النماذج» 10 مكتوبة في الكود. توّا الزوز في model_settings ويتبدّلو من «نماذج المساكن».
 */

const read = (f: string) => readFileSync(f, 'utf8')
const SQL = read('supabase/migrations/20270305090000_modeles_nombre.sql')

/** نفس firstModels في lib/model-queries.ts (الموديل server-only) */
const firstModels = <T,>(models: readonly T[], count: number): T[] => (count > 0 ? models.slice(0, count) : [...models])

describe('عدد النماذج من الإدارة', () => {
  it('الترحيل: الافتراضي كيما قبل (الكلّ في الأولى، 10 في المعرض)، بين 0 و200، بلا وصول عمومي', () => {
    expect(SQL).toContain('home_count smallint not null default 0 check (home_count between 0 and 200)')
    expect(SQL).toContain('latest_count smallint not null default 10 check (latest_count between 0 and 200)')
    expect(SQL).toContain('insert into model_settings (id) values (true) on conflict (id) do nothing;')
    expect(SQL).toContain('alter table model_settings enable row level security;')
    const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()
    expect(files).toContain('20270305090000_modeles_nombre.sql')
    // اللي يجيو من بعد ما يمسّوش العددين (عمود جديد في نفس الجدول، كيما ideas_count، مسموح)
    for (const f of files.slice(files.indexOf('20270305090000_modeles_nombre.sql') + 1)) {
      expect(readFileSync(`supabase/migrations/${f}`, 'utf8'), f).not.toMatch(/home_count|latest_count/)
    }
  })

  it('صفر = الكلّ، وإلّا الأحدث بالعدد', () => {
    expect(read('lib/model-queries.ts')).toContain('export const firstModels = <T,>(models: readonly T[], count: number): T[] => (count > 0 ? models.slice(0, count) : [...models])')
    expect(firstModels([1, 2, 3, 4], 0)).toEqual([1, 2, 3, 4])
    expect(firstModels([1, 2, 3, 4], 2)).toEqual([1, 2])
    expect(firstModels([1, 2], 5)).toEqual([1, 2])
  })

  // الصفحة الأولى ما عادش فيها شريط النماذج (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): home_count يقعد
  // محفوظ في الإدارة أما ما عادش يبدّل شيء فيها؛ المعرض يقرا latest_count كيما قبل
  it('المعرض يقرا العدد من الحافظة العمومية، والصفحة الأولى ما عادش تقرا home_count', () => {
    expect(read('lib/public-cache.ts')).toContain("export const publicModelSettings = kept('model-settings', () => getModelSettings())")
    expect(read('app/[locale]/page.tsx')).not.toContain('home_count')
    const gallery = read('app/[locale]/modeles/models-list.tsx')
    expect(gallery).toContain('modelSettings.latest_count > 0')
    expect(gallery).toContain('<ModelsRoll models={firstModels(all, modelSettings.latest_count)}')
    expect(gallery).not.toContain('const LATEST = 10')
  })

  it('الإدارة تكتبهم، وبعد الحفظ الصفحتين يتجدّدو', () => {
    const page = read('app/[locale]/admin/modeles/page.tsx')
    expect(page).toContain('<input id="ms-home" name="home_count"')
    expect(page).toContain('<input id="ms-latest" name="latest_count"')
    const action = read('lib/actions/models.ts')
    const body = action.slice(action.indexOf('export async function saveModelSettingsAction('))
    expect(body).toContain("await requireStaff(locale, 'citizens.models')")
    expect(body).toContain('revalidatePublic(`/${locale}`)')
    expect(body).toContain('revalidatePublic(`/${locale}/modeles`)')
    for (const k of ['settingsTitle', 'homeCount', 'homeCountHint', 'latestCount', 'latestCountHint'] as const) {
      expect(ar.models[k], k).toBeTruthy()
      expect(fr.models[k], k).toBeTruthy()
    }
    expect(ar.models.homeTitle).toBe('نماذج تعطيك فكرة')
  })
})
