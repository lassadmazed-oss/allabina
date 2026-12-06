// تطبيق أندرويد (06/12/2026) — يبني android/ ويحطّ الـAPK في public/app/allabina.apk (زرّ «حمّل التطبيق»، lib/in-app.ts).
//
//   npm run apk
//
// يلزمو: Android Studio (فيه Java والـSDK)، ومفتاح الإمضاء في Desktop\al-labina-android-cle\cle.properties (ولّا الملفّ
// اللي يسمّيه ALLABINA_ANDROID_KEY). المفتاح ما يدخلش للمشروع أبداً؛ بلاه أندرويد ما يقبلش التحديث فوق التطبيق المثبّت.
//
// المحتوى هو الموقع: نشرة عادية تكفي. الـAPK ما يتبنى من جديد كان كي يتبدّل المدخل، الأيقونة ولّا الإعدادات —
// وقبلها زيد واحد لـversionCode في android/app/build.gradle.kts.
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const root = process.cwd()
const android = join(root, 'android')
const javaHome = process.env.JAVA_HOME || 'C:\\Program Files\\Android\\Android Studio\\jbr'
const sdk = process.env.ANDROID_HOME || join(homedir(), 'AppData', 'Local', 'Android', 'Sdk')
const key = process.env.ALLABINA_ANDROID_KEY || join(homedir(), 'Desktop', 'al-labina-android-cle', 'cle.properties')
const built = join(android, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk')
const target = join(root, 'public', 'app', 'allabina.apk')

function fail(message) {
  console.error(`\n✗ ${message}`)
  process.exit(1)
}

if (!existsSync(join(javaHome, 'bin'))) fail(`Java ما لقيتهاش في ${javaHome} (ركّب Android Studio ولّا حطّ JAVA_HOME)`)
if (!existsSync(sdk)) fail(`الـSDK متاع أندرويد ما لقيتوش في ${sdk} (ولّا حطّ ANDROID_HOME)`)
if (!existsSync(key)) fail(`مفتاح الإمضاء ما لقيتوش: ${key}\n  هو نفس المفتاح لكلّ نسخة — بلاه أندرويد ما يقبلش التحديث فوق التطبيق المثبّت.`)

const env = { ...process.env, JAVA_HOME: javaHome, ANDROID_HOME: sdk, ALLABINA_ANDROID_KEY: key }
const run = (cmd, args, cwd) => spawnSync(cmd, args, { cwd, env, stdio: 'inherit', shell: process.platform === 'win32' })

console.log('… نبني التطبيق (android/)')
const gradle = run(`"${join(android, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew')}"`, ['assembleRelease', '--console=plain'], android)
if (gradle.status !== 0 || !existsSync(built)) fail('البناء ما كمّلش (شوف الغلطة الفوق)')

// نفس البصمة اللي في public/.well-known/assetlinks.json، وإلّا الموقع يطلع بشريط العنوان في التطبيق
const tools = join(sdk, 'build-tools')
const latest = readdirSync(tools).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).at(-1)
const apksigner = join(tools, latest, process.platform === 'win32' ? 'apksigner.bat' : 'apksigner')
const signed = spawnSync(`"${apksigner}"`, ['verify', '--print-certs', `"${built}"`], { env, encoding: 'utf8', shell: process.platform === 'win32' })
const digest = /certificate SHA-256 digest: ([0-9a-f]{64})/.exec(signed.stdout ?? '')?.[1]
if (!digest) fail(`الإمضاء ما تقراش:\n${signed.stdout}${signed.stderr}`)
const links = JSON.parse(readFileSync(join(root, 'public', '.well-known', 'assetlinks.json'), 'utf8'))
const expected = links[0].target.sha256_cert_fingerprints[0].replace(/:/g, '').toLowerCase()
if (digest !== expected) fail(`بصمة الإمضاء (${digest}) موش هي اللي في public/.well-known/assetlinks.json (${expected})`)

mkdirSync(join(root, 'public', 'app'), { recursive: true })
copyFileSync(built, target)
const gradleFile = readFileSync(join(android, 'app', 'build.gradle.kts'), 'utf8')
const version = /versionName = "([^"]+)"/.exec(gradleFile)?.[1]
const code = /versionCode = (\d+)/.exec(gradleFile)?.[1]
console.log(`\n✓ public/app/allabina.apk — النسخة ${version} (${code})، ${Math.round(statSync(target).size / 1024)} KB، الإمضاء صحيح`)
console.log('  باش يوصل للناس: انشر الموقع كيف العادة.')
