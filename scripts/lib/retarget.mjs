// تحويل ترحيل مكتوب لـ`public` إلى مخطّط آخر — يستعمله scripts/migrate-schema.mjs.
//
// الترحيلات تسحب الصلاحيات «in schema public» بعد كلّ جدول. على مشروع Supabase
// يحمل الموقع القديم في `public`، ذاك السطر كما هو يقطع عن الموقع القديم
// جداوله ودوالّه. فنحوّل الاسم إلى مخطّطنا، ثمّ نرفض الملفّ إن بقيت فيه كلمة
// public في غير موضع الدور (`from public` / `to public`).

export const SCHEMA_NAME = /^[a-z][a-z0-9_]{0,30}$/

/** الشفرة بلا تعليقات ولا نصوص بين علامتَي اقتباس: ما يُنفَّذ فعلاً */
const codeOf = (sql) => sql.replace(/--[^\n]*/g, '').replace(/'(?:[^']|'')*'/g, "''")

/** مواضع كلمة public التي ليست اسم الدور */
export function strayPublic(sql) {
  const code = codeOf(sql)
  return [...code.matchAll(/\bpublic\b/gi)]
    .filter((m) => !/\b(from|to)\s+$/i.test(code.slice(Math.max(0, m.index - 12), m.index)))
    .map((m) => code.slice(Math.max(0, m.index - 40), m.index + 20).replace(/\s+/g, ' '))
}

export function retarget(sql, schema, file = 'sql') {
  if (!SCHEMA_NAME.test(schema) || schema === 'public') throw new Error(`اسم مخطّط غير صالح: ${schema}`)
  const out = sql.replace(/\bschema\s+public\b/gi, `schema ${schema}`)
  const stray = strayPublic(out)
  if (stray.length > 0) throw new Error(`${file}: كلمة public باقية بعد التحويل («${stray[0]}») — لا يُطبَّق شيء.`)
  return out
}
