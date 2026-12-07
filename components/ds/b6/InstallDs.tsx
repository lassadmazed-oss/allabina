'use client'

import { useState } from 'react'
import { useInstallState, type InstallTexts } from '@/components/InstallApp'
import { Ic3d, Ico, pick } from '@/components/ds/light'
import { APK_PATH } from '@/lib/in-app'
import type { Locale } from '@/lib/i18n'

/** زرّ المشاركة متاع الآيفون: مربّع وسهم للفوق */
function ShareGlyph() {
  return (
    <svg className="b6-share" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12" />
      <path d="m8 7 4-4 4 4" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  )
}

/** الخطوات بأرقام في دوائر (كيما «كيفاش يعمل البرنامج؟» في التصميم) */
function Steps({ steps }: { steps: readonly string[] }) {
  return (
    <ol className="b6-steps">
      {steps.map((step, i) => (
        <li key={i}>
          <b aria-hidden="true">{i + 1}</b>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  )
}

/**
 * «ثبّت التطبيق» في صفحة /application، بلبنات التصميم (الدفعة 6، 07/12/2026). نفس السلوك اللي كان (InstallApp
 * mode="inline"): زرّ نافذة Chrome كي تكون جاهزة (موش أندرويد)، الأندرويد بالـAPK وخطواتو، والآيفون بخطوات Safari —
 * الزوز ديما ظاهرين؛ داخل فيسبوك/إنستغرام: «حلّ في المتصفّح» و«انسخ الرابط»؛ مثبّت: سطر «التطبيق مثبّت».
 *
 * زدنا: البطاقتين يترسمو من الخادم (الصفحة مخبّية، ما تقفزش وقت يوصل الكشف)، وبطاقة تليفونك فيها «تليفونك».
 */
export default function InstallDs({ texts, locale }: { texts: InstallTexts; locale: Locale }) {
  const L = pick(locale)
  const { ready, device, browser, canPrompt, installed, install } = useInstallState()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.href.replace(/[?#].*$/, ''))
      setCopied(true)
    } catch {
      /* ما فمّاش حافظة */
    }
  }
  const mine = <span className="b6-mine">{L('تليفونك', 'Votre téléphone')}</span>

  if (ready && installed) {
    return (
      <p id="install-done" className="b6-note b6-note--ok">
        <Ic3d name="medal" size={44} />
        <span>{texts.installed}</span>
      </p>
    )
  }
  if (ready && browser === 'in-app') {
    return (
      <div id="install-inapp" className="b6-note">
        <Ic3d name="globe" size={44} />
        <p>{texts.inApp}</p>
        <button type="button" onClick={copy} className="btn btn-dark">
          <Ico id={copied ? 'check' : 'copy'} className="i" />
          {copied ? texts.copied : texts.copyLink}
        </button>
      </div>
    )
  }

  return (
    <div className="b6-install">
      {canPrompt && device !== 'android' && (
        <button id="install-now" type="button" onClick={install} className="btn btn-dark btn-lg b6-install-now">
          <Ico id="mobile" className="i" />
          {texts.installNow}
        </button>
      )}
      <div className="b6-devs">
        {/* أندرويد: الـAPK متاع التطبيق (بالمدخل)، موش نافذة Chrome */}
        <article className={`b6-dev b6-dev--android${device === 'android' ? ' is-mine' : ''}`} aria-labelledby="install-android-t">
          <div className="b6-dev-top">
            <span className="b6-dev-ic" aria-hidden="true">
              <Ic3d name="phone" size={56} />
            </span>
            <div>
              <small>{texts.android}</small>
              <h3 id="install-android-t">{texts.androidTitle}</h3>
            </div>
            {device === 'android' && mine}
          </div>
          <a id="install-apk" href={APK_PATH} download="allabina.apk" className="btn btn-dark btn-lg b6-dev-go">
            {texts.apk}
            <Ico id="arrow" className="i i-move b6-flip" />
          </a>
          <Steps steps={texts.androidSteps} />
        </article>
        <article className={`b6-dev${device === 'ios' ? ' is-mine' : ''}`} aria-labelledby="install-ios-t">
          <div className="b6-dev-top">
            <span className="b6-dev-ic" aria-hidden="true">
              <Ic3d name="globe" size={56} />
            </span>
            <div>
              <small>{texts.iphone}</small>
              <h3 id="install-ios-t">
                {texts.iosTitle} <ShareGlyph />
              </h3>
            </div>
            {device === 'ios' && mine}
          </div>
          <Steps steps={texts.iosSteps} />
          <p className="b6-dev-note">{texts.iosOther}</p>
        </article>
      </div>
      {ready && device === 'desktop' && <p className="b6-dev-desk">{texts.desktop}</p>}
    </div>
  )
}
