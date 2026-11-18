// كلمة سرّ جديدة لحساب من فريق اللَّبنة — يكتبها صاحبها بيده في الطرفية.
//
//   node scripts/set-password.mjs <البريد> [ملفّ البيئة]
//
// لماذا سكربت: كلمة السرّ القديمة لا تُقرأ من أيّ مكان (القاعدة تحفظ بصمتها فقط)،
// والمنصّة بلا استرجاع بالبريد بعد. من نسي كلمته يكتب واحدة جديدة هنا.
//
// · الكلمة تُكتب مرّتين، لا تظهر على الشاشة، ولا تُقرأ من سطر الأوامر ولا من
//   متغيّر بيئة — فلا تبقى في سجلّ الطرفية ولا في ملفّ.
// · حساب موظّف في هذه المنصّة وحده: بريد مواطن أو مزوّد أو بريد غير مسجَّل يُرفض.
// · على مشروع يتقاسمه موقع آخر، الكلمة واحدة للبريد الواحد: تتبدّل هناك أيضاً.
import { createClient } from '@supabase/supabase-js'
import { clientOptions, findAuthUser } from './lib/auth-user.mjs'

const MIN = 12
const [email, envFile = '.env.local'] = process.argv.slice(2)
if (!email || !email.includes('@')) {
  console.error('الاستعمال: node scripts/set-password.mjs <البريد> [ملفّ البيئة]')
  process.exit(1)
}
if (!process.stdin.isTTY) {
  console.error('يُشغَّل في طرفية حقيقية: كلمة السرّ تُكتب باليد، لا تُمرَّر من أمر آخر.')
  process.exit(1)
}
process.loadEnvFile(envFile)

const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, clientOptions())

const user = await findAuthUser(sb, email.trim().toLowerCase())
const { data: profile } = user ? await sb.from('users').select('kind, status, full_name').eq('id', user.id).maybeSingle() : { data: null }
if (!user || !profile || profile.kind !== 'staff') {
  console.error(`${email}: ليس حساب موظّف في هذه المنصّة. (حساب المدير العامّ يُنشأ بـ create-admin.mjs.)`)
  process.exit(1)
}
console.log(`الحساب: ${profile.full_name} — ${email}`)

/** سطر يُكتب بلا أن يظهر */
function ask(label) {
  return new Promise((resolve) => {
    process.stdout.write(label)
    const chars = []
    const stdin = process.stdin
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')
    const done = (value) => {
      stdin.setRawMode(false)
      stdin.pause()
      stdin.off('data', onData)
      process.stdout.write('\n')
      resolve(value)
    }
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') return done(chars.join(''))
        if (ch === '\u0003') {
          stdin.setRawMode(false)
          process.stdout.write('\nأُلغي. لم يتبدّل شيء.\n')
          process.exit(130)
        }
        if (ch === '\u007f' || ch === '\b') chars.pop()
        else if (ch >= ' ') chars.push(ch)
      }
    }
    stdin.on('data', onData)
  })
}

const first = await ask(`كلمة السرّ الجديدة (${MIN} حرفاً على الأقلّ، لا تظهر وأنت تكتب): `)
if (first.length < MIN) {
  console.error(`قصيرة: ${MIN} حرفاً على الأقلّ. لم يتبدّل شيء.`)
  process.exit(1)
}
const second = await ask('أعد كتابتها: ')
if (first !== second) {
  console.error('الكلمتان مختلفتان. لم يتبدّل شيء.')
  process.exit(1)
}

const { error } = await sb.auth.admin.updateUserById(user.id, { password: first })
if (error) {
  console.error(`فشل التبديل: ${error.message}`)
  process.exit(1)
}
console.log('تمّ. ادخل الآن بالبريد وكلمة السرّ الجديدة. (الجلسات المفتوحة بهذا الحساب أُغلقت.)')
