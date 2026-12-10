import Link from 'next/link'
import Icon from '@/components/Icon'
import { AutoFile, StayForm, StayToast } from '@/components/PartnerPageLive'
import StepHead from '@/components/partenaire/StepHead'
import { StickySave } from '@/components/partenaire/PartnerParts'
import { Banner, Flash, Pill, btnPrimary, btnSmall } from '@/components/ui'
import { stayEspaceAction } from '@/lib/actions/esp-partenaire'
import { removePartnerPhotoAction, saveBannerSloganAction, setCoverPhotoAction, uploadPartnerPhotoAction } from '@/lib/actions/partners'
import { BANNER_STRIP_VISIBLE } from '@/lib/ads'
import { requireSupplier } from '@/lib/auth'
import { afterPageHref, stepsDone } from '@/lib/esp-partenaire'
import { getPartnerState } from '@/lib/esp-partenaire-queries'
import { fileImage, gridSizes } from '@/lib/file-image'
import { formatNumber, formatQuantity, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { ep, withEspMessages } from '@/lib/i18n/esp-partenaire'
import { fill, tpl } from '@/lib/lbina-text'
import { pageStateOf } from '@/lib/partner-page'
import { getPacks, getPartnerMedia } from '@/lib/partner-queries'
import { packFits, partnerSlug } from '@/lib/partners'
import { sb } from '@/lib/supabase'
import { limitText } from '@/lib/pack-limits'
import { packOfferText } from '@/lib/i18n/v4/pack-offer'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: ep(toLocale((await params).locale)).page.steps.s3 }
}

/**
 * P2 — الخطوة 3 من 3: صور أعمالك. كلّ تصويرة ترتفع بنقرة (وتتسجّل في بلاصتها)، أوّلها الغلاف. عدد التصاور من
 * الباك (photoAllowance)؛ كي يوفى الحدّ: الباكات اللي تحلّل أكثر في «الباك والفواتير». الزرّ الذهبي يعدّي
 * للمنتجات (ولّا النماذج، ملفّ الأعمال، الباك للبنك).
 */
export default async function PartnerPageStepThree({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.partners
  const k = t.safhati
  const e = ep(locale)
  const d = e.page
  const session = await requireSupplier(locale)
  const base = `/${locale}/fournisseur`

  const [st, media, allPacks, { data: supplier }] = await Promise.all([
    getPartnerState(session.supplierId, base),
    getPartnerMedia(session.supplierId),
    getPacks(false),
    sb().from('suppliers').select('banner_text, banner_status, banner_refuse_reason').eq('id', session.supplierId).maybeSingle(),
  ])
  const allowed = st.photosAllowed
  const atLimit = media.length >= allowed
  // الباكات اللي تحلّل أكثر تصاور، لمهنتو — من الباكات نفسها، موش أرقام مكتوبة
  const bigger = allPacks.filter((x) => x.is_active && !x.is_free && packFits(x, st.trade) && x.max_photos > allowed).sort((a, b) => a.max_photos - b.max_photos)
  const sloganStatus = (['none', 'pending', 'published', 'refused'] as const).find((x) => x === supplier?.banner_status) ?? 'none'
  const sloganTone = { none: 'gray', pending: 'amber', published: 'green', refused: 'red' } as const

  const done = stepsDone(st.completion)
  const after = afterPageHref(base, st.space, st.trade)
  const goLabel = st.space === 'bank' ? d.toPack : st.space === 'architect' ? (st.trade === 'architecte' ? d.toModels : d.toPortfolio) : d.toItems
  const state = pageStateOf({ visible: st.visible, requested: !!st.requestedPack })
  const stateTone = { draft: 'gray', waiting: 'amber', live: 'green' } as const

  return (
    <div className="safhati">
      <StepHead base={base} current={3} done={done} d={d} lede={d.s3Lede} state={{ label: k.state[state], tone: stateTone[state] }} publicHref={`/${locale}/partenaires/${partnerSlug(st.ref)}`} />
      <Flash ok={sp.ok} err={sp.err} t={withEspMessages(t, locale)} />

      <section id="photos" className="safhati-card scroll-mt-28">
        <div className="safhati-card-head">
          <span className="safhati-card-icon">
            <Icon name="camera" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="display text-base font-bold text-ink sm:text-lg">{k.photos.title}</h2>
            <p className="text-xs leading-6 text-muted">{k.photos.coverHint}</p>
          </div>
          <p id="photos-quota" className={`safhati-quota ${atLimit ? 'is-full' : ''}`}>
            {k.photos.quota}: <span className="num font-extrabold">{ltr(`${formatQuantity(media.length)} / ${limitText(allowed, '∞', formatQuantity)}`)}</span>
            {!st.pack && <span className="font-normal"> ({k.photos.beforePack})</span>}
          </p>
        </div>

        <ul id="my-photos" className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {media.map((m, index) => (
            <li key={m.id} className={`safhati-photo ${index >= allowed ? 'is-over' : ''}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- صورة صاحبها، تُقرأ من /api/files بعد فحص الجلسة */}
              <img {...fileImage(`/api/files/partner/${m.id}`, 'card', gridSizes({ base: 2, sm: 3, lg: 4 }))} alt={m.caption ?? ''} loading="lazy" className="aspect-square w-full object-cover" />
              {index === 0 && <span className="safhati-cover">{k.photos.cover}</span>}
              {/* any photo can be the banner, in one tap, as on «Ma page» (manager 09/12/2026); it stays on this screen */}
              {index > 0 && index < allowed && (
                <StayForm name="cover_set" stay={stayEspaceAction} action={setCoverPhotoAction} className="cs-make-cover is-start">
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="media_id" value={m.id} />
                  <button type="submit">{t.v4espaces.page.makeCover}</button>
                </StayForm>
              )}
              <StayForm name="photo_remove" stay={stayEspaceAction} action={removePartnerPhotoAction} className="safhati-photo-x">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="media_id" value={m.id} />
                <button type="submit" aria-label={k.photos.remove} title={k.photos.remove}>
                  <Icon name="close" className="size-4" />
                </button>
              </StayForm>
              {(m.caption || index >= allowed) && <span className="safhati-photo-cap">{index >= allowed ? k.photos.over : m.caption}</span>}
            </li>
          ))}
          {/* مربّع «أضف صورة»: يرفع بنقرة؛ وقت يوفى الحدّ يورّي الباكات اللي تحلّل أكثر */}
          {!atLimit ? (
            <li>
              <StayForm name="photo" stay={stayEspaceAction} action={uploadPartnerPhotoAction} className="h-full" reset>
                <input type="hidden" name="locale" value={locale} />
                <AutoFile id="v-photo" name="photo" accept="image/jpeg,image/png,image/webp" busy={k.who.uploading} className="safhati-add">
                  <Icon name="plus" className="size-7" />
                  <span>{k.photos.add}</span>
                </AutoFile>
                <input id="v-caption" name="caption" maxLength={120} aria-label={k.photos.caption} placeholder={`${k.photos.caption} (${t.common.optional})`} className="ui-input mt-2 text-xs" />
              </StayForm>
            </li>
          ) : (
            bigger.length > 0 && (
              <li>
                <Link href={`${base}/abonnement/packs`} id="photos-more" className="safhati-add is-locked">
                  <Icon name="lock" className="size-6" />
                  <span>{k.photos.more}</span>
                </Link>
              </li>
            )
          )}
        </ul>
        {atLimit && bigger.length === 0 && <Banner tone="info">{t.err.photo_limit}</Banner>}

        {bigger.length > 0 && (
          <div id="photos-upsell" className="safhati-upsell">
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-ink">{tpl(k.photos.upsellTitle, { n: formatNumber(allowed) })}</p>
              <p className="text-xs leading-6 text-ink-soft">{tpl(k.photos.upsellText, { list: bigger.map((x) => limitText(x.max_photos, packOfferText(locale).unlimited, formatNumber)).join(` ${k.photos.or} `) })}</p>
            </div>
            <Link href={`${base}/abonnement/packs`} className={`${btnPrimary} ${btnSmall} shrink-0`}>
              {d.morePhotos}
            </Link>
          </div>
        )}
      </section>

      {/* «بانيير إشهاري يعرّف بيه»: الشريط مخبّى (24/11/2026) والجملة لا تظهر إلّا فيه: لا نطلبها ما دام كذلك */}
      {BANNER_STRIP_VISIBLE && (
        <section id="banniere" className="safhati-card scroll-mt-28">
          <h2 className="display text-base font-bold text-ink">{p.sloganTitle}</h2>
          <p className="mb-3 text-xs leading-6 text-muted">{p.sloganHint}</p>
          <p className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <Pill tone={sloganTone[sloganStatus]}>{p.sloganStatus[sloganStatus]}</Pill>
            {sloganStatus === 'refused' && supplier?.banner_refuse_reason && <span className="text-xs text-ink-soft">{supplier.banner_refuse_reason as string}</span>}
          </p>
          <StayForm name="slogan" stay={stayEspaceAction} action={saveBannerSloganAction} className="grid gap-3">
            <input type="hidden" name="locale" value={locale} />
            <input id="v-slogan" name="banner_text" maxLength={80} defaultValue={(supplier?.banner_text as string | null) ?? ''} aria-label={p.sloganTitle} className="ui-input" />
            <div>
              <button type="submit" className={btnPrimary}>
                {p.sloganSave}
              </button>
            </div>
          </StayForm>
          {!st.pack || st.pack.is_free ? <p className="mt-3 text-xs text-muted">{p.sloganNoBanner}</p> : null}
        </section>
      )}

      <StickySave id="step-save" href={after} label={goLabel} side={<span>{fill(d.stepOf, { n: '3' })}</span>} />
      <StayToast close={k.packs.close} />
    </div>
  )
}
