// Test data for the client space (agent 2, 08/12/2026) — THE LOCAL DATABASE ONLY (127.0.0.1 / localhost).
//
//   npm run seed:client-space            (reads .env.local; refuses any other database, with no override)
//
// For the quick-login citizen «مواطن (تجربة)» (phone 29000001), so «مشروعي» and «وثائقي» have both cases:
//   - a second request: a villa in Monastir (gov 52), 220 m², 2 floors, sent 75 days ago, taken through
//     under_study → pending_decision → accepted_conditional → in_progress by the request functions;
//   - its project «فيلا المنستير (تجربة فضاء الحريف)»: villa, active, contract 380 000 HT at 19 %, signed 40 days ago,
//     technical lead technique@labina.test, chefprojet@labina.test as chef_projet;
//   - one site report two days ago, submitted then validated through validate_site_report, with one line;
//   - «وثائقي»: three papers asked by the team (open): the ID card and the land title on the citizen's first request,
//     the approved plan on the villa.
// Run it again and it adds nothing: the project is found by its name, each ask by its title on its request.
// Needs the demo accounts first (npm run seed:demo).
import { createClient } from '@supabase/supabase-js'
import { clientOptions } from './lib/auth-user.mjs'

process.loadEnvFile('.env.local')
const url = process.env.SUPABASE_URL ?? ''
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(url)) {
  console.error(`Refused: ${url || 'no SUPABASE_URL'} is not the local database. This seed only runs on 127.0.0.1.`)
  process.exit(1)
}
const sb = createClient(url, process.env.SUPABASE_SECRET_KEY, clientOptions())
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000)
const dateOf = (d) => d.toISOString().slice(0, 10)

const PROJECT = 'فيلا المنستير (تجربة فضاء الحريف)'
const MARK = '(تجربة فضاء الحريف)'

const citizen = must(await sb.from('citizens').select('id').eq('phone', '29000001').maybeSingle(), 'citizen')
const users = must(await sb.from('users').select('id, email').in('email', ['technique@labina.test', 'chefprojet@labina.test', 'admin@labina.test']), 'users')
const userOf = (email) => users.find((u) => u.email === email)?.id
const [lead, chef, admin] = ['technique@labina.test', 'chefprojet@labina.test', 'admin@labina.test'].map(userOf)
if (!citizen || !lead || !chef || !admin) {
  console.error('The demo accounts are missing (citizen 29000001, technique@, chefprojet@, admin@): run npm run seed:demo first.')
  process.exit(1)
}

// ── the villa: request → project on site → validated report ──
let project = must(await sb.from('projects').select('id').eq('name', PROJECT).maybeSingle(), 'find project')
let villa = project ? must(await sb.from('housing_requests').select('id, ref').eq('project_id', project.id).maybeSingle(), 'find villa request') : null
if (project && villa) {
  console.log(`already there: ${villa.ref} → project ${project.id}`)
} else {
  const requestId = must(
    await sb.rpc('create_housing_request', { p_citizen: citizen.id, p_type: 'villa', p_gov: '52', p_area: 220, p_level: 'standard', p_description: `فيلا R+1 بأربعة بيوت ${MARK}`, p_actor: null }),
    'create_housing_request'
  )
  must(await sb.from('housing_requests').update({ city: 'المنستير', floors: 2, created_at: daysAgo(75).toISOString() }).eq('id', requestId), 'request details')
  project = must(
    await sb
      .from('projects')
      .insert({ name: PROJECT, project_type_code: 'villa', governorate_code: '52', technical_lead_id: lead, status: 'active', contract_amount: 380000, contract_tax_mode: 'HT', contract_vat_rate: 19, contract_signed_on: dateOf(daysAgo(40)), created_at: daysAgo(70).toISOString() })
      .select('id')
      .single(),
    'project'
  )
  for (const [to, note, withProject] of [['under_study', null], ['pending_decision', null], ['accepted_conditional', 'مقبول (تجربة)'], ['in_progress', null, true]])
    must(await sb.rpc('set_housing_request_status', { p_request: requestId, p_to: to, p_actor: admin, p_note: note, p_project: withProject ? project.id : null }), `status ${to}`)
  must(await sb.from('project_members').upsert({ project_id: project.id, user_id: chef, site_role: 'chef_projet', added_by: admin }, { onConflict: 'project_id,user_id', ignoreDuplicates: true }), 'chef de projet')

  const report = must(await sb.from('site_reports').insert({ project_id: project.id, report_date: dateOf(daysAgo(2)), status: 'draft' }).select('id').single(), 'report')
  must(await sb.from('site_report_entries').insert({ report_id: report.id, author_id: chef, body: 'صبّينا سقف الطابق الأوّل، والحديد تثبّت وتراجع قبل الصبّ.' }), 'report line')
  must(await sb.from('site_reports').update({ status: 'submitted', submitted_at: daysAgo(2).toISOString() }).eq('id', report.id), 'report submitted')
  must(await sb.rpc('validate_site_report', { p_report: report.id, p_actor: admin }), 'report validated')
  villa = must(await sb.from('housing_requests').select('id, ref').eq('id', requestId).single(), 'villa request')
  console.log(`added: ${villa.ref} → project ${project.id}, report ${report.id}`)
}

// ── «وثائقي»: the papers the team asks for ──
const first = must(
  await sb.from('housing_requests').select('id, ref').eq('citizen_id', citizen.id).is('deleted_at', null).neq('id', villa.id).order('created_at', { ascending: true }).limit(1).maybeSingle(),
  'first request'
)
const ASKS = [
  first && { request: first, kind: 'identite', title: 'نسخة من بطاقة التعريف', note: 'الوجهين، والكتيبة واضحة.' },
  first && { request: first, kind: 'propriete', title: 'شهادة ملكية الأرض', note: 'ولّا عقد الشراء إذا الشهادة مازالت ما خرجتش.' },
  { request: villa, kind: 'plan', title: 'المخطّط المصادق عليه من البلدية', note: null },
].filter(Boolean)
for (const a of ASKS) {
  const there = must(await sb.from('document_asks').select('id').eq('request_id', a.request.id).eq('title', a.title).limit(1), 'find ask')
  if (there.length) {
    console.log(`already there: «${a.title}» on ${a.request.ref}`)
    continue
  }
  must(await sb.from('document_asks').insert({ request_id: a.request.id, kind: a.kind, title: a.title, note: a.note, created_by: admin }), 'ask')
  console.log(`added: «${a.title}» on ${a.request.ref}`)
}
