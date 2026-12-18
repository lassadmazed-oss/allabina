import Link from 'next/link'
import CopyText from '@/components/CopyText'
import MetaLinkCard from '@/components/MetaLinkCard'
import RefreshWhile from '@/components/RefreshWhile'
import SocialTextEditor from '@/components/SocialTextEditor'
import { Empty, Notice, PageHead, Tabs } from '@/components/admin/kit'
import Fit from '@/components/admin/kit/Fit'
import { Card, Pill, btnDanger, btnGhost, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { approveSocialAction, confirmInstagramAction, markSocialDoneAction, refuseSocialAction, reopenSocialAction, retrySocialAction, saveSocialTextAction } from '@/lib/actions/social'
import { requireStaff } from '@/lib/auth'
import { started } from '@/lib/early-read'
import { siteUrl } from '@/lib/emails'
import { fileImage } from '@/lib/file-image'
import { formatDate, formatNumber } from '@/lib/format'
import { getDict, toLocale, type Dict, type Locale } from '@/lib/i18n'
import { getMetaConnection, metaReady } from '@/lib/meta'
import { videoDownloadLinks, videoLinks } from '@/lib/site-video'
import { BODY_MAX, CHANNELS, MAX_PHOTOS, TAB_STATUSES, TABS, generateBody, instagramErrorKind, isTab, pageCount, sourcePath, toPage, toTunisLocal, type Channel, type Tab } from '@/lib/social'
import { countSocialTabs, getSocialPosts, type SocialPost } from '@/lib/social-queries'
import KeepFold from '@/components/admin/kit/KeepFold'

// «صادق وانشر» ما عادش يستنّى Meta (ينشر ورا الجواب، السرعة 6): المدّة العادية (300 ثانية)، والصفحة في نفس
// الخادم متاع بقيّة الإدارة — اللي يقعد سخون — موش في خادم وحدها يبرد

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).social.title }
}

/** حيث يتنشر يدوياً (تيك توك، ولّا شبكة موش مربوطة) */
const NETWORK_HOME: Record<Channel, string> = {
  facebook: 'https://www.facebook.com/profile.php?id=61596999448685',
  instagram: 'https://www.instagram.com/allabina11/',
  tiktok: 'https://www.tiktok.com/upload',
}

/** الصورة JPEG بالمقاس الكبير، من نفس الموقع (للتنزيل والنشر بيد) */
const photoPath = (photo: { id: string; kind: 'site' | 'model' | 'partner' }): string => `/api/files/${photo.kind}/${photo.id}?w=1280&f=jpg`

const tunisTime = (iso: string): string => {
  const local = toTunisLocal(iso)
  return `${formatDate(iso)} ${local.slice(11, 16)}`
}

/**
 * المنشورات (30/11/2026، سيف، بتصويرة «Réseaux» متاع مزاد): «أي حاجة تهبط تجيني هوني نشوف شنو فما انونسي
 * للفيسبوك وللسوشيال ميديا، وانا نبرو فيها ولا نصلح فيها ولا نزيدها ولا نمنجلها». بطاقة لكلّ منشور: المرجع، التاريخ،
 * النوع، العنوان، الشبكات، «برمج»، «صادق وانشر» و«ارفض»، ومعاينة كلّ شبكة بنصّها اللي يتصلّح في بلاصتو.
 * لمسؤول النشر والمونتاج (media.publish).
 * Admin compact (owner 08/12/2026, part B): no lede; the tabs under the title; the posts in a box that scrolls; in each
 * post its state and its buttons first, the three networks' previews (photos + text to fix) folded behind one line.
 */
export default async function PublicationsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ tab?: string; page?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const s = t.social
  const tab: Tab = isTab(sp.tab) ? sp.tab : 'review'
  // عشرة في الصفحة (03/12/2026، «صغّر صفحة المنشورات»)
  let pageNo = toPage(sp.page)
  // speed (11/12/2026): the tab counts, the page's posts and the Meta link need no session: they start with the session
  // check (a refused session drops them). Same reads as before.
  const reads = started(
    Promise.all([
      countSocialTabs(),
      tab === 'accounts' ? Promise.resolve([] as SocialPost[]) : getSocialPosts(TAB_STATUSES[tab], tab === 'review', pageNo),
      getMetaConnection(),
    ]),
  )
  await requireStaff(locale, 'media.publish')
  const [counts, first, meta] = await reads
  let posts = first
  const pages = tab === 'accounts' ? 1 : pageCount(counts[tab])
  // آخر منشور في آخر صفحة تصادق ولّا ترفض: الصفحة اللي قبلها، بلا ما يضيع الخبر اللي فوق
  if (tab !== 'accounts' && posts.length === 0 && pageNo > pages) {
    pageNo = pages
    posts = await getSocialPosts(TAB_STATUSES[tab], tab === 'review', pageNo)
  }
  const base = `/${locale}/admin/publications`
  // الفيديوات النهائية: روابط مشاهدة وتهبيط قصيرة الأجل (الخادم برك يعملها، lib/site-video.ts)
  const videoPaths = posts.flatMap((p) => (p.video ? [p.video.storage_path] : []))
  const [play, download] = videoPaths.length ? await Promise.all([videoLinks(videoPaths), videoDownloadLinks(videoPaths)]) : [new Map<string, string>(), new Map<string, string>()]

  return (
    <>
      <PageHead title={s.title}>
        <Tabs label={s.title} items={TABS.map((key) => ({ href: `${base}?tab=${key}`, label: s.tabs[key], count: key !== 'accounts' ? formatNumber(counts[key]) : undefined, on: tab === key, id: `social-tab-${key}` }))} />
      </PageHead>
      <Notice ok={sp.ok} err={sp.err} t={t} />
      <KeepFold />

      {tab === 'accounts' ? (
        <div className="grid gap-3">
          <p className="max-w-3xl text-xs leading-6 text-ink-soft">{s.accountsLede}</p>
          <MetaLinkCard locale={locale} t={t} meta={meta} ready={metaReady()} />
          <Card title={s.tiktokTitle}>
            <p className="text-sm leading-7 text-muted">{s.tiktokManual}</p>
          </Card>
          <p className="text-xs leading-6 text-faint">{s.scheduleNote}</p>
        </div>
      ) : posts.length === 0 ? (
        <Empty ai="megaphone" title={s.empty[tab]} />
      ) : (
        <Fit label={s.tabs[tab]} min={300}>
        <ul id="social-posts" className="grid gap-2.5">
          {posts.map((post) => (
            <li key={post.id} id={`p-${post.id}`} className="scroll-mt-24">
              <PostCard
                post={post}
                tab={tab}
                pageNo={pageNo}
                locale={locale}
                t={t}
                videoSrc={post.video ? play.get(post.video.storage_path) : undefined}
                videoDownload={post.video ? download.get(post.video.storage_path) : undefined}
              />
            </li>
          ))}
        </ul>
        </Fit>
      )}

      {/* منشور «يتنشر…» (ورا الجواب): البطاقة تتبدّل وحدها كي توصل النتيجة */}
      <RefreshWhile active={posts.some((post) => post.status === 'publishing')} />

      {tab !== 'accounts' && pages > 1 && (
        <nav id="social-pages" aria-label={s.pager.label} className="mt-2 flex flex-wrap items-center justify-between gap-3 text-sm">
          {pageNo > 1 ? (
            <Link href={`${base}?tab=${tab}${pageNo > 2 ? `&page=${pageNo - 1}` : ''}`} className={`${btnGhost} ${btnSmall}`}>
              {s.pager.prev}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted">
            {s.pager.page} <span className="num font-semibold text-ink">{formatNumber(pageNo)}</span> {s.pager.of} <span className="num">{formatNumber(pages)}</span>
          </span>
          {pageNo < pages ? (
            <Link href={`${base}?tab=${tab}&page=${pageNo + 1}`} className={`${btnGhost} ${btnSmall}`}>
              {s.pager.next}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  )
}

function PostCard({
  post,
  tab,
  pageNo,
  locale,
  t,
  videoSrc,
  videoDownload,
}: {
  post: SocialPost
  tab: Exclude<Tab, 'accounts'>
  pageNo: number
  locale: Locale
  t: Dict
  videoSrc?: string
  videoDownload?: string
}) {
  const s = t.social
  const source = post.source
  if (!source) return null
  const title = locale === 'fr' ? source.title_fr : source.title_ar
  // الصفحة اللي فيها المنشور: الاستمارة ترجّع لها (lib/actions/social.ts)
  const hidden = { locale, post_id: post.id, tab, ...(pageNo > 1 ? { page: String(pageNo) } : {}) }
  const pageField = pageNo > 1 ? <input type="hidden" name="page" value={pageNo} /> : null
  const editable = ['pending', 'scheduled', 'partial'].includes(post.status)
  const bodyOf = (channel: Channel) => post.bodies[channel] ?? generateBody(source, channel, post.ref, siteUrl())
  const shown: Channel[] = tab === 'review' ? [...CHANNELS] : post.channels

  return (
    <article className="rounded-2xl border border-line bg-surface p-3 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold tracking-wide text-muted uppercase">
            <span className="num" dir="ltr">
              {post.ref}
            </span>
            {' · '}
            <span className="num">{formatDate(post.created_at)}</span>
            {' · '}
            {s.kinds[source.kind]}
            {source.kind === 'progress' && (
              <>
                {' · '}
                {s.report} <span className="num">{formatDate(source.date)}</span>
              </>
            )}
            {' · '}
            {post.video ? (
              `🎬 ${s.video}`
            ) : post.photos.length > 0 ? (
              <>
                <span className="num">{formatNumber(post.photos.length)}</span> {s.photos}
              </>
            ) : (
              s.noPhoto
            )}
          </p>
          <h2 className="display mt-0.5 text-base leading-6 font-bold text-brand">
            <a href={sourcePath(source).replace(/^\/ar/, `/${locale}`)} target="_blank" rel="opener" className="hover:underline">
              {title}
            </a>
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            <Pill tone={post.status === 'published' ? 'green' : post.status === 'refused' ? 'red' : post.status === 'partial' ? 'amber' : post.status === 'pending' ? 'gold' : 'blue'}>{s.statuses[post.status]}</Pill>
            {post.scheduled_for && post.status === 'scheduled' && (
              <span className="ms-2">
                {s.scheduledFor}: <span className="num">{tunisTime(post.scheduled_for)}</span>
              </span>
            )}
            {post.decided_by && post.status !== 'pending' && (
              <span className="ms-2">
                {post.status === 'refused' ? s.refusedBy : s.decidedBy}: {post.decided_by}
              </span>
            )}
            {post.refuse_reason && <span className="ms-2">— {post.refuse_reason}</span>}
          </p>
        </div>

        {tab === 'review' && (
          <div className="flex flex-wrap items-start gap-2">
            <form action={refuseSocialAction} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="post_id" value={post.id} />
              {pageField}
              <input name="reason" maxLength={300} placeholder={s.refuseReason} aria-label={s.refuseReason} className={`${inputCls} h-8 w-40 py-1 text-xs`} />
              <button type="submit" className={`${btnDanger} ${btnSmall}`}>
                {s.refuse}
              </button>
            </form>
          </div>
        )}
        {(tab === 'refused' || (tab === 'queue' && post.status === 'scheduled')) && (
          <form action={reopenSocialAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="post_id" value={post.id} />
            {pageField}
            <input type="hidden" name="tab" value={tab} />
            <button type="submit" className={`${btnGhost} ${btnSmall}`}>
              {s.reopen}
            </button>
          </form>
        )}
      </div>

      {source.kind === 'partner' && !source.visible && ['pending', 'scheduled', 'partial'].includes(post.status) && (
        <p className="mt-2 rounded-lg bg-warn-soft px-3 py-1.5 text-xs leading-5 text-warn">{s.partnerHidden}</p>
      )}

      {/* «صادق وانشر»: الشبكات، «برمج»، والزرّ — كيما في مزاد */}
      {tab === 'review' && (
        <form action={approveSocialAction} className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-canvas px-3 py-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="post_id" value={post.id} />
          {pageField}
          <span className="text-xs font-semibold text-muted">{s.publishOn}</span>
          {CHANNELS.map((channel) => (
            <label key={channel} className="relative cursor-pointer">
              <input type="checkbox" name="channels" value={channel} defaultChecked={post.channels.includes(channel)} className="peer sr-only" />
              <span className="social-chip">
                {s.channels[channel]}
              </span>
            </label>
          ))}
          <label className="ms-auto flex items-center gap-2 text-xs text-muted">
            {s.schedule}
            <input type="datetime-local" name="scheduled_for" title={s.scheduleHint} className={`${inputCls} h-8 w-auto py-1 text-xs`} dir="ltr" />
          </label>
          <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
            {s.approve}
          </button>
        </form>
      )}

      {/* الطابور / المنشورة: نتيجة كلّ شبكة */}
      {tab !== 'review' && tab !== 'refused' && (
        <ul className="mt-2 grid gap-1.5">
          {post.channels.map((channel) => {
            const r = post.results.find((x) => x.channel === channel)
            const status = r?.status ?? 'pending'
            return (
              <li key={channel} className="rounded-xl border border-line bg-canvas px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-ink">{s.channels[channel]}</strong>
                  <Pill tone={status === 'done' ? 'green' : status === 'failed' ? 'red' : status === 'manual' ? 'amber' : 'gray'}>{s.results[status]}</Pill>
                  {r?.url && (
                    <a href={r.url} target="_blank" rel="noopener" className="text-xs font-semibold text-brand underline" dir="ltr">
                      {r.url.replace(/^https:\/\/(www\.)?/, '').slice(0, 48)}
                    </a>
                  )}
                  {r?.done_at && <span className="num text-xs text-faint">{formatDate(r.done_at)}</span>}
                </div>
                {status === 'failed' && r?.error && (() => {
                  // إنستغرام (18/12/2026): السبب بالعربي، ونصّ Meta صغير تحتو؛ و«ثبّت في إنستغرام» قبل «عاود»
                  const kind = channel === 'instagram' ? instagramErrorKind(r.error) : null
                  return (
                    <div className="mt-1 grid gap-1">
                      {kind && <p className="text-xs leading-6 text-bad">{s.igErrors[kind]}</p>}
                      <p className={kind ? 'text-[11px] text-faint' : 'text-xs text-bad'} dir="auto">
                        {r.error}
                      </p>
                      {channel === 'instagram' && (
                        <form action={confirmInstagramAction}>
                          <input type="hidden" name="locale" value={locale} />
                          {pageField}
                          <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                            {s.igConfirm}
                          </button>
                        </form>
                      )}
                    </div>
                  )
                })()}
                {status === 'manual' && r?.manual_reason && <p className="mt-1 text-xs leading-6 text-warn">{s.manual[r.manual_reason]}</p>}
                {status === 'pending' && r?.external_id && <p className="mt-1 text-xs leading-6 text-muted">{s.igProcessing}</p>}
                {status === 'pending' && !r?.external_id && r?.error === 'instagram_wait' && <p className="mt-1 text-xs leading-6 text-muted">{s.igQueued}</p>}
                {(status === 'manual' || status === 'failed') && post.status === 'partial' && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <CopyText text={bodyOf(channel)} label={s.copy} done={s.copied} className={`${btnGhost} ${btnSmall}`} />
                    {videoDownload && (
                      <a href={videoDownload} className={`${btnGhost} ${btnSmall}`}>
                        ⬇ {s.video}
                      </a>
                    )}
                    {post.photos.slice(0, MAX_PHOTOS[channel]).map((photo, i) => (
                      <a key={photo.id} href={photoPath(photo)} download={`${post.ref}-${i + 1}.jpg`} target="_blank" rel="noopener" title={s.download} className={`${btnGhost} ${btnSmall}`}>
                        ⬇ {s.photo} <span className="num">{i + 1}</span>
                      </a>
                    ))}
                    <a href={NETWORK_HOME[channel]} target="_blank" rel="noopener" className={`${btnGhost} ${btnSmall}`}>
                      {s.channels[channel]} ↗
                    </a>
                    <form action={markSocialDoneAction} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="post_id" value={post.id} />
                      {pageField}
                      <input type="hidden" name="channel" value={channel} />
                      <input type="url" name="url" required maxLength={500} placeholder={s.pasteLink} aria-label={s.pasteLink} className={`${inputCls} h-8 w-56 py-1 text-xs`} dir="ltr" />
                      <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                        {s.markDone}
                      </button>
                    </form>
                  </div>
                )}
              </li>
            )
          })}
          {post.status === 'partial' && post.results.some((r) => r.status === 'failed' || r.status === 'pending' || r.manual_reason === 'no_account' || r.manual_reason === 'no_instagram') && (
            <li>
              <form action={retrySocialAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="post_id" value={post.id} />
                {pageField}
                <button type="submit" className={`${btnGhost} ${btnSmall}`}>
                  {s.retry}
                </button>
              </form>
            </li>
          )}
        </ul>
      )}

      {/* المعاينة: كلّ شبكة بصورها ونصّها — النصّ يتصلّح في بلاصتو */}
      {tab !== 'published' && tab !== 'refused' && (
        <details className="mt-2 rounded-xl border border-line">
          <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-muted">
            {shown.map((channel) => s.channels[channel]).join(' · ')} <span className="num">({formatNumber(shown.length)})</span>
            {shown.some((channel) => post.bodies[channel]) && <span className="ms-2 text-gold">{s.edited}</span>}
          </summary>
        <div className="grid gap-3 p-2 pt-0 lg:grid-cols-3">
          {shown.map((channel) => (
            <section key={channel} aria-label={s.channels[channel]} className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface">
              <header className="flex items-center gap-2.5 border-b border-line px-3 py-2.5">
                <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-brand-deep text-xs font-bold text-white">
                  L
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">Al Labina</span>
                  <span className="block text-[11px] text-muted" dir="ltr">
                    {channel === 'facebook' ? s.channels.facebook : `@allabina11 · ${s.channels[channel]}`}
                  </span>
                </span>
              </header>
              {post.video ? (
                videoSrc ? (
                  <video src={videoSrc} controls preload="metadata" playsInline className={`w-full bg-black object-contain ${channel === 'facebook' ? 'aspect-video' : 'aspect-[4/5]'}`} />
                ) : (
                  <div className={`bg-black ${channel === 'facebook' ? 'aspect-video' : 'aspect-[4/5]'}`} />
                )
              ) : (
                <Photos post={post} channel={channel} />
              )}
              <div className="p-3">
                {post.bodies[channel] && <p className="mb-1 text-[11px] font-semibold text-gold">{s.edited}</p>}
                <SocialTextEditor
                  action={saveSocialTextAction}
                  hidden={{ ...hidden, channel }}
                  initial={bodyOf(channel)}
                  max={BODY_MAX}
                  label={`${s.channels[channel]} — ${title}`}
                  save={s.saveText}
                  chars={s.chars}
                  readOnly={!editable}
                />
              </div>
            </section>
          ))}
        </div>
        </details>
      )}
    </article>
  )
}

/** الصور كيما تبان في كلّ شبكة: فيسبوك شبكة من أربعة، إنستغرام 4:5 بالنقاط، تيك توك 3:4 بـ«1/n» */
function Photos({ post, channel }: { post: SocialPost; channel: Channel }) {
  const photos = post.photos.slice(0, MAX_PHOTOS[channel])
  if (photos.length === 0) return <div className="aspect-[4/3] bg-surface-2" />
  const src = (p: (typeof photos)[number]) => `/api/files/${p.kind}/${p.id}`
  if (channel === 'facebook') {
    const four = photos.slice(0, 4)
    return (
      <div className={`grid gap-0.5 bg-line ${four.length > 1 ? 'grid-cols-2' : ''}`}>
        {four.map((p, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={p.id} {...fileImage(src(p), 'card')} alt="" loading="lazy" className={`w-full object-cover ${four.length === 3 && i === 0 ? 'col-span-2 aspect-[2/1]' : 'aspect-square'}`} />
        ))}
      </div>
    )
  }
  return (
    <div className="relative">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...fileImage(src(photos[0]), 'card')} alt="" loading="lazy" className={`w-full object-cover ${channel === 'instagram' ? 'aspect-square' : 'aspect-[4/5]'}`} />
      {photos.length > 1 &&
        (channel === 'instagram' ? (
          <span className="absolute inset-x-0 bottom-2 flex justify-center gap-1">
            {photos.map((p, i) => (
              <span key={p.id} className={`size-1.5 rounded-full ${i === 0 ? 'bg-white' : 'bg-white/50'}`} />
            ))}
          </span>
        ) : (
          <span className="num absolute end-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">1/{photos.length}</span>
        ))}
    </div>
  )
}
