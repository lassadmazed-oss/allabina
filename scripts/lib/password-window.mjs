// نافذة Windows تعرض كلمة السرّ المؤقّتة لصاحبها — يستعملها scripts/temp-password.mjs.
//
// صاحب المشروع لم يجد الكلمة في تبويب الطرفية يوم 19/11/2026: نافذة فوق كلّ النوافذ،
// والكلمة منسوخة إلى الحافظة («Ctrl+V» في صفحة الدخول)، ثمّ تُفتح صفحة الدخول نفسها.
//
// · PowerShell يُشغَّل بأمر مرمَّز (UTF-16) حتّى تصل العربية سليمة.
// · الكلمة نفسها لا تدخل سطر الأوامر (يراه من يسرد العمليات على الجهاز): تمرّ في متغيّر
//   بيئة العملية الفرعية وحدها، ولا تُكتب في أيّ مخرَج.
// · `dry`: يحمّل كلّ شيء ويبني النصّ بلا حافظة ولا نافذة ولا متصفّح — للتثبّت من أنّ النافذة
//   ستشتغل قبل أن تُبدَّل الكلمة: كلمة بُدّلت ولم تُعرض لأحد حسابٌ مقفول.
import { spawnSync } from 'node:child_process'

const q = (s) => `'${String(s).replace(/'/g, "''")}'`
// LRE…PDF: الكلمة والبريد يُعرضان من اليسار داخل النصّ العربي، فلا تنقلب مجموعاتهما
const ltr = (expr) => `([char]0x202A + ${expr} + [char]0x202C)`

/** نصّ أمر PowerShell — يُختبر شكله في tests/account.test.ts */
export function windowScript(email) {
  const lines = [
    q('كلمة السرّ المؤقّتة:'),
    q(''),
    ltr('$p'),
    q(''),
    q('هي منسوخة توّا في الحاسوب. بعد «OK» تتحلّ صفحة الدخول:'),
    `(${q('1) البريد: ')} + ${ltr(q(email))})`,
    q('2) اضغط في خانة كلمة السرّ، ثمّ Ctrl+V'),
    q('3) الموقع يطلب منك حالاً أن تختار كلمتك أنت (اثنا عشر حرفاً على الأقلّ)'),
  ]
  return [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.Windows.Forms',
    '$p = $env:LABINA_TEMP',
    `$text = @(${lines.join(', ')}) -join [Environment]::NewLine`,
    `$title = ${q('اللَّبنة — كلمة سرّ مؤقّتة')}`,
    '$opts = [System.Windows.Forms.MessageBoxOptions]::RtlReading -bor [System.Windows.Forms.MessageBoxOptions]::RightAlign',
    "if ($env:LABINA_WINDOW_DRY -eq '1') { Write-Output ('DRY ' + $text.Length); exit 0 }",
    'Set-Clipboard -Value $p',
    // نافذة أمّ فوق كلّ النوافذ: الرسالة لا تختفي وراء المتصفّح
    '$owner = New-Object System.Windows.Forms.Form',
    '$owner.TopMost = $true',
    "[System.Windows.Forms.MessageBox]::Show($owner, $text, $title, 'OK', 'Information', 'Button1', $opts) | Out-Null",
    '$owner.Dispose()',
    'Start-Process $env:LABINA_LOGIN_URL',
  ].join('\n')
}

/** يعرض النافذة وينتظر «OK». true = اشتغلت. */
export function showWindow({ password, email, loginUrl, dry = false }) {
  if (process.platform !== 'win32') return false
  const run = spawnSync('powershell.exe', ['-NoProfile', '-STA', '-EncodedCommand', Buffer.from(windowScript(email), 'utf16le').toString('base64')], {
    env: { ...process.env, LABINA_TEMP: password, LABINA_LOGIN_URL: loginUrl, LABINA_WINDOW_DRY: dry ? '1' : '' },
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
  })
  return run.status === 0 && (!dry || /DRY \d+/.test(run.stdout ?? ''))
}
