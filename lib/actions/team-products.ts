'use server'

import { redirect } from 'next/navigation'
import { audit } from '@/lib/audit'
import { MAX_ARTICLE_PHOTOS } from '@/lib/choices'
import { parseDecimal } from '@/lib/format'
import { isUuid, opt, str, withFlash, withOpen } from '@/lib/form'
import { requireHouseTeam } from '@/lib/house-team'
import { toLocale } from '@/lib/i18n'
import { revalidatePublic } from '@/lib/revalidate'
import { fileOf, removeStored, storeUpload } from '@/lib/storage'
import { sb } from '@/lib/supabase'

/**
 * منتوجات «اللَّبنة» من وسط الإدارة (22/12/2026): نفس قواعد قطع الشريك (lib/actions/articles.ts) — كلّ جديد وكلّ تبديل
 * يستنّى المصادقة. معرّف الشركة من الخادم (requireHouseTeam)، ما يتقراش من النموذج.
 */

const PRICE_MAX = 100_000_000
const listOf = (locale: string): string => `/${locale}/admin/produits`

type Fields = { name: string; category_code: string; price: number; description: string | null }

async function readFields(form: FormData): Promise<Fields | { error: string }> {
  const name = str(form, 'name')
  const price = parseDecimal(str(form, 'price'))
  if (name.length < 2) return { error: 'name_required' }
  if (price === null || price <= 0 || price > PRICE_MAX) return { error: 'amount_invalid' }
  const { data: cat } = await sb().from('choice_categories').select('code').eq('code', str(form, 'category_code')).eq('is_active', true).maybeSingle()
  if (!cat) return { error: 'category_required' }
  return { name: name.slice(0, 120), category_code: cat.code as string, price, description: opt(form, 'description')?.slice(0, 1200) ?? null }
}

export async function addTeamProductAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const { session, houseId } = await requireHouseTeam(locale)
  const list = listOf(locale)
  const again = withOpen(list, 'new')
  const fields = await readFields(form)
  if ('error' in fields) redirect(withFlash(again, 'err', fields.error))

  // التصويرة تطلع قبل: كي ما تتقبلش، المنتوج ما يتسجّلش
  const file = fileOf(form, 'photo')
  const stored = file ? await storeUpload('partner', file) : null
  if (stored && !stored.ok) redirect(withFlash(again, 'err', stored.error))

  const { data, error } = await sb().from('partner_articles').insert({ ...fields, status: 'pending', supplier_id: houseId, entered_by: session.userId }).select('id, ref').single()
  if (error || !data) {
    if (stored?.ok) await removeStored('partner', stored.file.path)
    redirect(withFlash(again, 'err', 'generic'))
  }
  if (stored?.ok) {
    const { error: mediaError } = await sb()
      .from('partner_media')
      .insert({ supplier_id: houseId, article_id: data.id, storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, sort: 0 })
    if (mediaError) await removeStored('partner', stored.file.path)
  }
  await audit(session, 'article.create', 'partner_article', data.id, { after: { ref: data.ref, ...fields } })
  // «سجّل وزيد آخر»: نفس الورقة ترجع محلولة وفارغة
  redirect(withFlash(str(form, 'then') === 'more' ? again : list, 'ok', 'article_sent'))
}

/** المنتوج، كان هو متاع «اللَّبنة» */
async function houseArticle(houseId: string, id: string): Promise<{ id: string; name: string; price: number; status: string } | null> {
  if (!isUuid(id)) return null
  const { data } = await sb().from('partner_articles').select('id, name, price, status').eq('id', id).eq('supplier_id', houseId).maybeSingle()
  return data as { id: string; name: string; price: number; status: string } | null
}

const REVIEW = { status: 'pending', refuse_reason: null, decided_by: null, decided_at: null }

export async function saveTeamProductAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const { session, houseId } = await requireHouseTeam(locale)
  const mine = await houseArticle(houseId, str(form, 'id'))
  if (!mine) redirect(withFlash(listOf(locale), 'err', 'not_found'))
  const page = `${listOf(locale)}/${mine.id}`
  const fields = await readFields(form)
  if ('error' in fields) redirect(withFlash(page, 'err', fields.error))

  const { error } = await sb().from('partner_articles').update({ ...fields, ...REVIEW }).eq('id', mine.id).eq('supplier_id', houseId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await audit(session, 'article.update', 'partner_article', mine.id, { before: { name: mine.name, price: mine.price, status: mine.status }, after: fields })
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'article_pending'))
}

/** يتسحب من الكاتالوج، ولّا يرجع (ويستنّى المصادقة من جديد) */
export async function archiveTeamProductAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const { session, houseId } = await requireHouseTeam(locale)
  const mine = await houseArticle(houseId, str(form, 'id'))
  if (!mine) redirect(withFlash(listOf(locale), 'err', 'not_found'))
  const archive = str(form, 'to') === 'archived'
  const { error } = await sb()
    .from('partner_articles')
    .update(archive ? { status: 'archived', refuse_reason: null } : REVIEW)
    .eq('id', mine.id)
    .eq('supplier_id', houseId)
  if (error) redirect(withFlash(listOf(locale), 'err', 'generic'))
  await audit(session, archive ? 'article.archive' : 'article.restore', 'partner_article', mine.id)
  revalidatePublic(listOf(locale))
  redirect(withFlash(listOf(locale), 'ok', archive ? 'article_archived' : 'article_pending'))
}

export async function addTeamProductPhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const { houseId } = await requireHouseTeam(locale)
  const mine = await houseArticle(houseId, str(form, 'id'))
  if (!mine) redirect(withFlash(listOf(locale), 'err', 'not_found'))
  const page = `${listOf(locale)}/${mine.id}`
  const { count } = await sb().from('partner_media').select('id', { count: 'exact', head: true }).eq('article_id', mine.id)
  if ((count ?? 0) >= MAX_ARTICLE_PHOTOS) redirect(withFlash(page, 'err', 'photo_limit'))
  const stored = await storeUpload('partner', fileOf(form, 'photo'))
  if (!stored.ok) redirect(withFlash(page, 'err', stored.error))
  const { error } = await sb()
    .from('partner_media')
    .insert({ supplier_id: houseId, article_id: mine.id, storage_path: stored.file.path, mime: stored.file.mime, size_bytes: stored.file.size, sort: count ?? 0 })
  if (error) {
    await removeStored('partner', stored.file.path)
    redirect(withFlash(page, 'err', 'generic'))
  }
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'photo_added'))
}

export async function removeTeamProductPhotoAction(form: FormData): Promise<void> {
  const locale = toLocale(form.get('locale'))
  const { houseId } = await requireHouseTeam(locale)
  const id = str(form, 'media_id')
  if (!isUuid(id)) redirect(withFlash(listOf(locale), 'err', 'not_found'))
  const { data: media } = await sb().from('partner_media').select('id, article_id, storage_path').eq('id', id).eq('supplier_id', houseId).not('article_id', 'is', null).maybeSingle()
  if (!media) redirect(withFlash(listOf(locale), 'err', 'not_found'))
  const page = `${listOf(locale)}/${media.article_id}`
  const { error } = await sb().from('partner_media').delete().eq('id', id).eq('supplier_id', houseId)
  if (error) redirect(withFlash(page, 'err', 'generic'))
  await removeStored('partner', media.storage_path as string)
  revalidatePublic(page)
  redirect(withFlash(page, 'ok', 'deleted'))
}
