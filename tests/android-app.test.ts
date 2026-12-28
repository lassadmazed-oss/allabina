import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { ANDROID_PACKAGE, APK_PATH, APP_VIEWPORT, IN_APP_CLASS, IN_APP_SCRIPT } from '@/lib/in-app'
import { SITE_URL } from '@/lib/seo'

/**
 * تطبيق أندرويد (06/12/2026) — «APK صغير ونظيف بمدخل، يحلّ الموقع… وزرّ تثبيت في الموقع كان الجهاز أندرويد»،
 * و«نحّي الزوم في التطبيق». الموقع والتطبيق لازم يعرفو بعضهم: نفس الاسم، نفس البصمة، نفس الرابط.
 */
const read = (file: string) => readFileSync(file, 'utf8')
const GRADLE = read('android/app/build.gradle.kts')
const MANIFEST = read('android/app/src/main/AndroidManifest.xml')
const STRINGS = read('android/app/src/main/res/values/strings.xml')
const LINKS = JSON.parse(read('public/.well-known/assetlinks.json')) as { relation: string[]; target: { namespace: string; package_name: string; sha256_cert_fingerprints: string[] } }[]
const SHELL = read('components/InstallApp.tsx')
/** التثبيت الكلّ في صفحة /application (28/12/2026: لا شريط ولا ورقة) */
const INSTALL = read('components/ds/v4/InstallV4.tsx')
const CONFIG = read('next.config.mjs')
const CSS = read('app/globals.css')
const LAYOUT = read('app/[locale]/layout.tsx')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (['build', '.gradle'].includes(name)) return []
    return statSync(path).isDirectory() ? files(path) : [path]
  })
}

describe('التطبيق والموقع يعرفو بعضهم', () => {
  it('نفس الاسم عند أندرويد في كلّ بلاصة', () => {
    expect(GRADLE).toContain(`applicationId = "${ANDROID_PACKAGE}"`)
    expect(GRADLE).toContain(`namespace = "${ANDROID_PACKAGE}"`)
    expect(LINKS[0].target.namespace).toBe('android_app')
    expect(LINKS[0].target.package_name).toBe(ANDROID_PACKAGE)
    expect(IN_APP_SCRIPT).toContain(`android-app://${ANDROID_PACKAGE}`)
  })

  it('البصمة متاع مفتاح الإمضاء في assetlinks.json (بلاها يطلع شريط العنوان فوق الموقع)', () => {
    expect(LINKS[0].relation).toEqual(['delegate_permission/common.handle_all_urls'])
    const [print] = LINKS[0].target.sha256_cert_fingerprints
    expect(print).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/)
  })

  it('التطبيق يحلّ الموقع الحيّ بالعربية، ويعرف نفسو للموقع', () => {
    expect(STRINGS).toContain(`<string name="launch_url" translatable="false">${SITE_URL}/ar</string>`)
    expect(STRINGS).toContain(`\\"site\\": \\"${SITE_URL}\\"`)
    expect(MANIFEST).toContain('android:name="asset_statements"')
    expect(MANIFEST).toContain(`android:host="${new URL(SITE_URL).host}"`)
    expect(MANIFEST).toContain('android.support.customtabs.trusted.DEFAULT_URL')
  })

  it('المدخل يحلّ الموقع كي يوفى، والتابلات تدور (بلا قفل)', () => {
    const intro = read('android/app/src/main/java/site/allabina/app/IntroActivity.java')
    expect(intro).toContain('extends LauncherActivity')
    expect(intro).toMatch(/shouldLaunchImmediately\(\) \{\s+return false;/)
    expect(intro).toContain('launchTwa()')
    expect(MANIFEST).not.toContain('android:screenOrientation=')
    expect(MANIFEST).not.toContain('trusted.SCREEN_ORIENTATION')
    // آخر لقطة في المدخل = التصويرة اللي يورّيها Chrome حتّى يوصل الموقع
    expect(MANIFEST).toContain('android:resource="@drawable/mark"')
  })

  it('المدخل في الوسط، بالكتيبة الكبيرة واللوغو الجديد (06/12/2026: «موش في الوسط، الكتيبة صغيرة، اللوغو الجديد»)', () => {
    const res = 'android/app/src/main/res/'
    const intro = read(`${res}layout/intro.xml`)
    const java = read('android/app/src/main/java/site/allabina/app/IntroActivity.java')
    // المجموعة الكلّ (شعار + اسم + شعار مكتوب) في وسط الشاشة، والشعار ينزل لوسطها قبل Chrome
    expect(intro).toMatch(/android:id="@\+id\/group"[\s\S]*?android:layout_gravity="center"/)
    expect(intro.indexOf('@+id/mark')).toBeGreaterThan(intro.indexOf('@+id/group'))
    expect(java).toContain('stage.getHeight() / 2f - markCenter')
    // نفس اللون في المدخل وفي تصويرة Chrome: ما يبانش «قفزة»
    expect(intro).toContain('android:background="@color/ink"')
    expect(MANIFEST).toMatch(/SPLASH_SCREEN_BACKGROUND_COLOR"\s+android:resource="@color\/ink"/)
    // اللوغو متاع allabina-desing (#i-logo): الحلقة + النقطة، بالذهبي
    const logo = 'M44.86,17A22,22 0,1 0,44.86 31H36.7A14.5,14.5 0,1 1,36.7 17Z'
    for (const f of ['mark.xml', 'mark_intro.xml', 'ic_launcher_foreground.xml']) {
      const xml = read(`${res}drawable/${f}`)
      expect(xml).toContain(logo)
      expect(xml).toContain('@color/gold_light')
    }
    expect(read(`${res}values/colors.xml`)).toContain('<color name="ink">#14171A</color>')
    expect(read(`${res}values/colors.xml`)).toContain('<color name="gold_light">#F7CD5C</color>')
    // Readex Pro كيف التصميم، وما بقاش Cairo
    expect(java).toContain('R.font.readex_bold')
    expect(java).not.toContain('cairo')
    expect(intro).toContain('@string/wordmark_latin')
    // الكتيبة كبيرة على التليفون، وأكبر على التابلات
    const size = (dir: string, name: string) => Number(read(`${res}${dir}/dimens.xml`).match(new RegExp(`name="${name}">(\\d+)`))![1])
    expect(size('values', 'name_size')).toBeGreaterThanOrEqual(48)
    expect(size('values', 'tagline_size')).toBeGreaterThanOrEqual(20)
    for (const name of ['mark_size', 'name_size', 'tagline_size']) expect(size('values-sw600dp', name)).toBeGreaterThan(size('values', name))
  })

  it('شاشة «إعدادات الموقع» مصرّح بيها: بلاها التطبيق يتسكّر كي يحلّ Chrome (06/12/2026)', () => {
    // LauncherActivity.launchTwa() ← ManageDataLauncherActivity.addSiteSettingsShortcut() ← setComponentEnabledSetting
    expect(MANIFEST).toContain('<activity android:name="com.google.androidbrowserhelper.trusted.ManageDataLauncherActivity">')
    expect(MANIFEST).toContain('android:name="android.support.customtabs.trusted.MANAGE_SPACE_URL"')
    expect(MANIFEST).toContain('android:manageSpaceActivity="com.google.androidbrowserhelper.trusted.ManageDataLauncherActivity"')
  })

  it('ما تبانش الشاشة الرئيسية بين المدخل والموقع (المحاكي 06/12/2026)', () => {
    // LauncherActivity يسكّر المدخل قبل ما Chrome يرسم: نقعدو تحتو حتّى يغطّينا، ونسكّرو في الحين كان رجع المستعمل
    const java = read('android/app/src/main/java/site/allabina/app/IntroActivity.java')
    expect(java).toMatch(/public void finish\(\) \{\s+if \(siteOpened && !stopped && !closeWhenCovered\) \{/)
    expect(java).toMatch(/protected void onStop\(\) \{[\s\S]*?if \(closeWhenCovered\) super\.finish\(\);/)
    expect(java).toMatch(/protected void onResume\(\) \{[\s\S]*?if \(closeWhenCovered\) \{\s+super\.finish\(\);/)
  })

  it('مفتاح الإمضاء ما يدخلش للمشروع', () => {
    const ignore = read('android/.gitignore')
    for (const rule of ['*.jks', '*.keystore', 'cle.properties', 'build/', '.gradle/']) expect(ignore).toContain(rule)
    expect(files('android').filter((f) => /\.(jks|keystore)$|cle\.properties$/.test(f))).toEqual([])
    expect(GRADLE).toContain('ALLABINA_ANDROID_KEY')
  })
})

describe('الـAPK على الموقع', () => {
  it('موجود، APK حقيقي، وخفيف', () => {
    const file = join('public', APK_PATH)
    expect(existsSync(file)).toBe(true)
    expect(readFileSync(file).subarray(0, 2).toString()).toBe('PK')
    expect(statSync(file).size).toBeLessThan(2 * 1024 * 1024)
  })

  it('يتحمّل (موش يتحلّ)، ديما آخر نسخة، وما يتّسجّلش في غوغل', () => {
    const rule = CONFIG.slice(CONFIG.indexOf("source: '/app/:file*'"), CONFIG.indexOf("source: '/app/:file*'") + 500)
    expect(rule).toContain('application/vnd.android.package-archive')
    expect(rule).toContain('attachment; filename="allabina.apk"')
    expect(rule).toContain('max-age=0')
    expect(rule).toContain('noindex')
    expect(CONFIG).toContain("source: '/.well-known/assetlinks.json'")
  })

  it('مصدر أندرويد ما يتبعثش مع الموقع لـVercel', () => {
    expect(read('.vercelignore')).toMatch(/^android\/\*\*$/m)
    expect(read('package.json')).toContain('"apk": "node scripts/build-apk.mjs"')
  })
})

describe('زرّ «حمّل التطبيق» على أندرويد', () => {
  it('أندرويد ياخو الـAPK، موش نافذة Chrome', () => {
    expect(INSTALL).toContain('href={APK_PATH}')
    expect(INSTALL).toContain('id="install-apk"')
    // أندرويد قبل نافذة Chrome في الترتيب
    expect(INSTALL).toMatch(/device === 'android'\) \{[\s\S]*else if \(canPrompt\)/)
  })

  it('ولا شريط ولا ورقة وحدهم (سيف 28/12/2026)؛ داخل التطبيق يتحسب مثبّت', () => {
    expect(SHELL).not.toMatch(/fixed|setTimeout|banner"|role="dialog"/)
    expect(SHELL).toMatch(/function standalone\(\): boolean \{\s+return inApp\(\) \|\|/)
  })

  it('النصوص بالزوز لغات', () => {
    for (const t of [ar, fr]) {
      expect(t.install.apk.length).toBeGreaterThan(5)
      expect(t.install.androidSteps).toHaveLength(4)
      expect(t.install.androidSteps.join(' ')).toContain('allabina.apk')
    }
  })
})

describe('بلا تكبير داخل التطبيق برك', () => {
  it('السكريبت يقفل التكبير كي الصفحة في التطبيق، والموقع في المتصفّح يقعد يتكبّر', () => {
    expect(APP_VIEWPORT).toContain('user-scalable=no')
    expect(APP_VIEWPORT).toContain('maximum-scale=1')
    expect(APP_VIEWPORT).toContain('viewport-fit=cover')
    expect(IN_APP_SCRIPT).toContain('(display-mode: standalone)')
    expect(IN_APP_SCRIPT).toContain(`classList.add('${IN_APP_CLASS}')`)
    expect(IN_APP_SCRIPT).toContain('gesturestart')
    expect(LAYOUT).toContain('<script dangerouslySetInnerHTML={{ __html: IN_APP_SCRIPT }} />')
    expect(LAYOUT).not.toMatch(/userScalable|maximumScale/)
    expect(CSS).toMatch(/html\.in-app \{\s+touch-action: pan-x pan-y;\s+\}/)
  })

  it('السكريبت يخدم: في المتصفّح ما يمسّ شيء، وفي التطبيق يقفل', () => {
    const SITE_VIEWPORT = 'width=device-width, initial-scale=1, viewport-fit=cover'
    const page = (standalone: boolean, referrer = '') => {
      const classes = new Set<string>()
      const meta = {
        content: SITE_VIEWPORT,
        getAttribute() {
          return this.content
        },
        setAttribute(_: string, v: string) {
          this.content = v
        },
      }
      const listeners: string[] = []
      const observers: (() => void)[] = []
      const document = {
        documentElement: { classList: { add: (c: string) => classes.add(c) } },
        head: {},
        referrer,
        querySelector: () => meta,
        addEventListener: (name: string) => listeners.push(name),
      }
      const matchMedia = (q: string) => ({ matches: standalone && q === '(display-mode: standalone)' })
      class MutationObserver {
        constructor(callback: () => void) {
          observers.push(callback)
        }
        observe() {}
      }
      new Function('document', 'matchMedia', 'navigator', 'MutationObserver', IN_APP_SCRIPT)(document, matchMedia, {}, MutationObserver)
      // Next يعاود يكتب الـviewport كي تتنقّل: يرجع مقفول
      meta.content = SITE_VIEWPORT
      observers.forEach((callback) => callback())
      return { classes: [...classes], viewport: meta.content, listeners }
    }
    expect(page(false)).toEqual({ classes: [], viewport: 'width=device-width, initial-scale=1, viewport-fit=cover', listeners: [] })
    expect(page(true)).toEqual({ classes: [IN_APP_CLASS], viewport: APP_VIEWPORT, listeners: ['gesturestart'] })
    expect(page(false, `android-app://${ANDROID_PACKAGE}/`).classes).toEqual([IN_APP_CLASS])
  })
})
