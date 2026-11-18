// سطرٌ يُكتب في الطرفية بلا أن يظهر (كلمة سرّ). يرجع النصّ، أو null إن أُلغي بـ Ctrl+C.
//
// الطرفية تُوضع في الوضع الخامّ: كلّ ضغطة تصلنا كما هي ولا تُطبع.
//   Enter ← انتهى السطر · Backspace ← يمحو آخر حرف · Ctrl+C ← إلغاء
//   الأسهم وما شابهها (تبدأ بـ ESC) تُهمَل كاملةً، فلا تدخل حروفها في الكلمة
//   لصقٌ بعدّة حروف في دفعة واحدة يُقبل
export function askHidden(label, stdin = process.stdin, stdout = process.stdout) {
  return new Promise((resolve) => {
    stdout.write(label)
    const chars = []
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')
    const done = (value) => {
      stdin.setRawMode(false)
      stdin.pause()
      stdin.off('data', onData)
      stdout.write('\n')
      resolve(value)
    }
    function onData(chunk) {
      for (const ch of String(chunk)) {
        if (ch === '\r' || ch === '\n') return done(chars.join(''))
        if (ch === '\u0003') return done(null)
        if (ch === '\u001b') return // سهم أو مفتاح وظيفة: باقي الدفعة جزء منه
        if (ch === '\u007f' || ch === '\b') chars.pop()
        else if (ch >= ' ') chars.push(ch)
      }
    }
    stdin.on('data', onData)
  })
}
