import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

const read = (path: string) => readFileSync(path, 'utf8')
const ROLL = read('components/ModelsRoll.tsx')
const CARD = read('components/ModelCard.tsx')
const HOME = read('app/[locale]/page.tsx')
// المعرض: نفس القائمة بلا فرز وبالفرز (04/12/2026، الصفحات المخبّية)
const GALLERY = read('app/[locale]/modeles/models-list.tsx')
const QUERIES = read('lib/model-queries.ts')

/**
 * صاحب المشروع (29/11/2026): «نماذج المساكن … نحبهم يقعدوا ديما يمشيوا ويدوروا، وخلّي الخدم ليهم
 * التوالى هما الأولين».
 */
describe('نماذج المساكن تدور، والأحدث في الأوّل', () => {
  it('الزائر يلقى الأحدث نشراً في الأوّل', () => {
    expect(QUERIES).toMatch(/getPublishedModels[\s\S]*?\.order\('published_at', \{ ascending: false, nullsFirst: false \}\)\s*\.order\('sort'\)/)
  })

  it('الشريط يدور بلا انقطاع: نفس دوران واجهة الشركاء، والنسخة الثانية مخفية', () => {
    expect(ROLL).toContain('className="banner-strip models-roll"')
    expect(ROLL).toContain('trackClassName="banner-track banner-track--big"')
    expect(ROLL).toContain('Math.max(1, Math.ceil(12 / items.length))')
    expect(ROLL).toContain("aria-hidden={hidden || undefined}")
    // النسخة الثانية للدوران يزيدها المتصفّح (السرعة 7، 03/12/2026): الصفحة فيها القائمة مرّة وحدة
    expect(ROLL).toContain('<LoopTrack id={id} className="banner-strip models-roll" trackClassName="banner-track banner-track--big" seconds={loop.length * 6}')
    expect(ROLL).not.toContain('`b-${i}`')
    // النسخة: ما يوصللهاش Tab، وصورتها بلا نصّ بديل
    expect(CARD).toContain('tabIndex={hidden ? -1 : undefined}')
    expect(CARD).toContain("alt={hidden ? '' : title}")
  })

  // الصفحة الأولى ولّات index.html متاع التصميم (06/12/2026، «الصفحات اللي صمّمتها استعملهم كيما هوما»): ما فيهاش شريط
  // النماذج؛ يقعد في المعرض برك
  it('في المعرض آخر عشرة فوق (بلا فرز برك) — العدد من الإدارة (30/11/2026)؛ الصفحة الأولى بلا شريط', () => {
    expect(HOME).not.toContain('<ModelsRoll ')
    expect(GALLERY).toContain('!band && all.length > 3 && modelSettings.latest_count > 0 ? firstModels(all, modelSettings.latest_count)')
    expect(GALLERY).toContain('{latest.length > 0 && <ModelsLatestDs models={latest} locale={locale} t={t} />}')
    // يدوروا بنفس LoopTrack (يتسحب، يوقف تحت الصبع، يرجع بعد 4 ثواني)
    expect(read('components/ds/modeles/ModelsLatestDs.tsx')).toContain('<LoopTrack id="models-roll"')
    expect(ar.models.latest).toBe('آخر النماذج')
    expect(fr.models.latest).toBe('Les derniers modèles')
  })
})
