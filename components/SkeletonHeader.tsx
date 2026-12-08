'use client'

import { useParams } from 'next/navigation'
import { useEffect } from 'react'
import { BRAND_AR, Ico } from '@/components/ds/light'
import { iconHref } from '@/components/ds/sprite-url'
import '@/styles/ds/style.css'
import '@/styles/ds-extra.css'

/**
 * The public header inside the page skeleton (owner 08/12/2026, via the manager: a blank dark pill «reads like a
 * broken header»). It is the real header's markup with the design's own classes (components/PublicHeader.tsx): the
 * logo «اللَّبنة», the four links and «اكتشف», «ابدأ مشروعك» and the menu button. Only the page under it greys out.
 *
 * No data and no session: a loading.tsx gets no params, so the language comes from the URL here (useParams). It is a
 * picture of the header (aria-hidden, nothing focusable): the page's own header takes over a moment later. The
 * phone, language and account slots are left out (they depend on the visitor).
 *
 * The design's header slides in on every mount (style.css ds-hdrIn). This one doesn't, and once it has shown, the
 * page's header doesn't slide in again on top of it (html.sk-seen, styles/v4/page-skeleton.css).
 */
const WORDS = {
  ar: { links: ['الشركاء', 'قصص النجاح', 'كيف تشتغل', 'من نحن'], discover: 'اكتشف', cta: 'ابدأ مشروعك' },
  fr: { links: ['Partenaires', 'Réalisations', 'Comment ça marche', 'Présentation'], discover: 'Découvrir', cta: 'Démarrer mon projet' },
}

export default function SkeletonHeader() {
  const params = useParams<{ locale?: string }>()
  const w = params?.locale === 'fr' ? WORDS.fr : WORDS.ar
  useEffect(() => {
    document.documentElement.classList.add('sk-seen')
  }, [])
  return (
    <div className="ds ds-chrome sk-chrome" aria-hidden="true">
      <header className="site-header hdr-solid">
        <div className="container">
          <div className="nav">
            <span className="brand">
              <svg className="brand-mark" aria-hidden="true">
                <use href={iconHref('logo')} />
              </svg>
              <span className="brand-text">
                <span className="brand-ar">{BRAND_AR}</span>
                <span className="brand-en">AL LABINA</span>
              </span>
            </span>
            <div className="nav-links">
              {w.links.map((label) => (
                <a key={label}>{label}</a>
              ))}
              <div className="dd">
                <span className="dd-btn">
                  {w.discover}{' '}
                  <svg className="chev" aria-hidden="true">
                    <use href={iconHref('chev')} />
                  </svg>
                </span>
              </div>
            </div>
            <div className="nav-actions">
              <span className="nav-cta">
                <span>{w.cta}</span>
                <span className="arrow-swap" aria-hidden="true">
                  <Ico id="arrow" className="i" />
                  <Ico id="arrow" className="i" />
                </span>
              </span>
              <span className="nav-toggle">
                <svg aria-hidden="true">
                  <use href={iconHref('menu')} />
                </svg>
              </span>
            </div>
          </div>
        </div>
      </header>
    </div>
  )
}
