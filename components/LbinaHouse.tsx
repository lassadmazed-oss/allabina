/**
 * رسم الدار اللي تتبنى في 20 مرحلة — برنامج «لبنة بلبنة» (05/12/2026). الرسم هو رسم ملفّ صاحب المشروع (20.html) كيما هو،
 * مخرّج بسكريبت: كلّ مرحلة طبقة، تبان كي نوصلولها (`is-visible`) والمرحلة الجارية تتضوّى بالأصفر (`is-current`).
 * «المقطع الداخلي»: الشبكات (السباكة، الكهرباء، الجبس، المطبخ) تبان؛ «الواجهة الخارجية» من المرحلة 14: حيوط كاملة
 * تغطّيها. النصوص من القاموس، والمفتاح مرسوم. الحركة في app/globals.css («.lbina-layer»).
 */
export type LbinaHouseTexts = { soil: string; permit: string; plans: string; congrats: string; done: string }

/** من المرحلة هذي الواجهة الخارجية تتسكّر (المرطوب الخارجي) */
export const LBINA_FACADE_STAGE = 14

export default function LbinaHouse({ stage, cutaway, label, texts }: { stage: number; cutaway: boolean; label: string; texts: LbinaHouseTexts }) {
  const exterior = !cutaway && stage >= LBINA_FACADE_STAGE
  const layer = (n: number, inner = false) => `lbina-layer${n <= stage ? ' is-visible' : ''}${n === stage ? ' is-current' : ''}${inner && exterior ? ' lbina-inner-off' : ''}`
  return (
    <svg viewBox="0 0 760 430" role="img" aria-label={label} className="block h-auto w-full select-none">
      <defs>
      <linearGradient id="lbina-skyGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#DCEBFA" />
      <stop offset="68%" stopColor="#F6F8FB" />
      <stop offset="100%" stopColor="#EFECE4" />
      </linearGradient>
      <linearGradient id="lbina-soilGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#C8B69E" />
      <stop offset="35%" stopColor="#B09B80" />
      <stop offset="100%" stopColor="#8C765C" />
      </linearGradient>
      <linearGradient id="lbina-concreteGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#9CA3AF" />
      <stop offset="100%" stopColor="#6B7280" />
      </linearGradient>
      <pattern id="lbina-blockPattern" width="24" height="14" patternUnits="userSpaceOnUse">
      <rect width="24" height="14" fill="#CBD5E1" />
      <path d="M 0 14 L 24 14 M 12 0 L 12 14" stroke="#94A3B8" strokeWidth="1.3" />
      </pattern>
      <pattern id="lbina-tilePattern" width="22" height="10" patternUnits="userSpaceOnUse">
      <rect width="22" height="10" fill="#E9DFCF" />
      <path d="M 0 10 L 22 10 M 11 0 L 11 10" stroke="#CBBBA2" strokeWidth="1" />
      </pattern>
      <pattern id="lbina-blueprintPat" width="28" height="28" patternUnits="userSpaceOnUse">
      <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#0EA5E9" strokeWidth="0.7" strokeOpacity="0.28" />
      </pattern>
      </defs>
      <rect x="0" y="0" width="760" height="315" fill="url(#lbina-skyGrad)" />
      <circle cx="680" cy="62" r="26" fill="#FDE68A" opacity="0.75" />
      <rect x="0" y="315" width="760" height="115" fill="url(#lbina-soilGrad)" />
      <line x1="0" y1="315" x2="760" y2="315" stroke="#8C765C" strokeWidth="3" />
      <g className={layer(1)}>
      <g>
      <rect x="128" y="285" width="6" height="42" fill="#F5BE0B" stroke="#191D21" strokeWidth="1.5" />
      <polygon points="128,285 148,292 128,299" fill="#EF4444" />
      <rect x="626" y="285" width="6" height="42" fill="#F5BE0B" stroke="#191D21" strokeWidth="1.5" />
      <polygon points="626,285 606,292 626,299" fill="#EF4444" />
      <line x1="134" y1="296" x2="626" y2="296" stroke="#EF4444" strokeWidth="1.8" strokeDasharray="6 4" />
      </g>
      <g>
      <line x1="380" y1="305" x2="380" y2="405" stroke="#191D21" strokeWidth="3" strokeDasharray="4 3" />
      <circle cx="380" cy="405" r="6" fill="#F5BE0B" stroke="#191D21" strokeWidth="2" />
      <rect x="332" y="392" width="96" height="18" rx="4" fill="#191D21" opacity="0.85" />
      <text x="380" y="404" textAnchor="middle" fill="#F5BE0B" fontSize="9.5" fontWeight="bold">{texts.soil}</text>
      </g>
      </g>
      <g className={layer(2)}>
      <rect x="145" y="105" width="470" height="210" rx="8" fill="url(#lbina-blueprintPat)" stroke="#0EA5E9" strokeWidth="1.2" strokeDasharray="6 4" />
      <rect x="170" y="155" width="420" height="160" fill="none" stroke="#0284C7" strokeWidth="1.2" strokeDasharray="4 4" opacity="0.65" />
      <g transform="translate(30, 26)">
      <rect x="0" y="0" width="142" height="52" rx="10" fill="#FFFFFF" stroke="#191D21" strokeWidth="2" />
      <circle cx="24" cy="26" r="13" fill="#FEF7DF" stroke="#F5BE0B" strokeWidth="2" />
      <path d="M 18 26 L 22 30 L 30 21" fill="none" stroke="#10B981" strokeWidth="3" strokeLinecap="round" />
      <text x="88" y="23" textAnchor="middle" fill="#191D21" fontSize="10.5" fontWeight="800">{texts.permit}</text>
      <text x="88" y="38" textAnchor="middle" fill="#0284C7" fontSize="9" fontWeight="700">{texts.plans}</text>
      </g>
      </g>
      <g className={layer(3)}>
      <rect x="160" y="315" width="440" height="72" fill="#6D5A43" />
      <rect x="165" y="375" width="80" height="10" rx="2" fill="#D1D5DB" stroke="#6B7280" />
      <rect x="340" y="375" width="80" height="10" rx="2" fill="#D1D5DB" stroke="#6B7280" />
      <rect x="515" y="375" width="80" height="10" rx="2" fill="#D1D5DB" stroke="#6B7280" />
      </g>
      <g className={layer(4)}>
      <g>
      <polygon points="170,375 240,375 228,352 182,352" fill="url(#lbina-concreteGrad)" stroke="#374151" strokeWidth="1.5" />
      <rect x="195" y="318" width="20" height="36" fill="#9CA3AF" stroke="#374151" strokeWidth="1.5" />
      <polygon points="345,375 415,375 403,352 357,352" fill="url(#lbina-concreteGrad)" stroke="#374151" strokeWidth="1.5" />
      <rect x="370" y="318" width="20" height="36" fill="#9CA3AF" stroke="#374151" strokeWidth="1.5" />
      <polygon points="520,375 590,375 578,352 532,352" fill="url(#lbina-concreteGrad)" stroke="#374151" strokeWidth="1.5" />
      <rect x="545" y="318" width="20" height="36" fill="#9CA3AF" stroke="#374151" strokeWidth="1.5" />
      <line x1="199" y1="302" x2="199" y2="370" stroke="#B45309" strokeWidth="2" />
      <line x1="211" y1="302" x2="211" y2="370" stroke="#B45309" strokeWidth="2" />
      <line x1="374" y1="302" x2="374" y2="370" stroke="#B45309" strokeWidth="2" />
      <line x1="386" y1="302" x2="386" y2="370" stroke="#B45309" strokeWidth="2" />
      <line x1="549" y1="302" x2="549" y2="370" stroke="#B45309" strokeWidth="2" />
      <line x1="561" y1="302" x2="561" y2="370" stroke="#B45309" strokeWidth="2" />
      </g>
      </g>
      <g className={layer(5)}>
      <rect x="172" y="320" width="416" height="24" fill="#A89F91" />
      <rect x="166" y="302" width="428" height="20" rx="2" fill="#6B7280" stroke="#1F2937" strokeWidth="2" />
      <line x1="174" y1="312" x2="586" y2="312" stroke="#F5BE0B" strokeWidth="1.6" strokeDasharray="8 4" />
      </g>
      <g className={layer(6)}>
      <rect x="170" y="168" width="18" height="134" fill="#9CA3AF" stroke="#374151" strokeWidth="1.5" />
      <rect x="308" y="168" width="16" height="134" fill="#9CA3AF" stroke="#374151" strokeWidth="1.5" />
      <rect x="444" y="168" width="16" height="134" fill="#9CA3AF" stroke="#374151" strokeWidth="1.5" />
      <rect x="572" y="168" width="18" height="134" fill="#9CA3AF" stroke="#374151" strokeWidth="1.5" />
      <circle cx="179" cy="210" r="3" fill="#F5BE0B" />
      <circle cx="179" cy="260" r="3" fill="#F5BE0B" />
      <circle cx="316" cy="210" r="3" fill="#F5BE0B" />
      <circle cx="452" cy="210" r="3" fill="#F5BE0B" />
      <circle cx="581" cy="210" r="3" fill="#F5BE0B" />
      </g>
      <g className={layer(7)}>
      <rect x="188" y="168" width="120" height="134" fill="url(#lbina-blockPattern)" stroke="#64748B" strokeWidth="1.2" />
      <rect x="324" y="168" width="120" height="134" fill="url(#lbina-blockPattern)" stroke="#64748B" strokeWidth="1.2" />
      <rect x="460" y="168" width="112" height="134" fill="url(#lbina-blockPattern)" stroke="#64748B" strokeWidth="1.2" />
      <rect x="212" y="205" width="72" height="58" fill="#DCEBFA" stroke="#475569" strokeWidth="2" />
      <rect x="352" y="202" width="64" height="100" fill="#DCEBFA" stroke="#475569" strokeWidth="2" />
      <rect x="482" y="205" width="68" height="58" fill="#DCEBFA" stroke="#475569" strokeWidth="2" />
      </g>
      <g className={layer(8)}>
      <rect x="156" y="148" width="448" height="22" rx="3" fill="#4B5563" stroke="#191D21" strokeWidth="2" />
      <g fill="#9CA3AF">
      <rect x="172" y="153" width="22" height="11" rx="2" />
      <rect x="206" y="153" width="22" height="11" rx="2" />
      <rect x="240" y="153" width="22" height="11" rx="2" />
      <rect x="274" y="153" width="22" height="11" rx="2" />
      <rect x="308" y="153" width="22" height="11" rx="2" />
      <rect x="342" y="153" width="22" height="11" rx="2" />
      <rect x="376" y="153" width="22" height="11" rx="2" />
      <rect x="410" y="153" width="22" height="11" rx="2" />
      <rect x="444" y="153" width="22" height="11" rx="2" />
      <rect x="478" y="153" width="22" height="11" rx="2" />
      <rect x="512" y="153" width="22" height="11" rx="2" />
      <rect x="546" y="153" width="22" height="11" rx="2" />
      </g>
      </g>
      <g className={layer(9)}>
      <rect x="160" y="118" width="440" height="30" fill="#CBD5E1" stroke="#475569" strokeWidth="1.6" />
      <polygon points="176,148 584,148 584,141 176,136" fill="#94A3B8" />
      </g>
      <g className={layer(10)}>
      <rect x="160" y="114" width="440" height="7" rx="2" fill="#191D21" />
      <line x1="165" y1="117" x2="595" y2="117" stroke="#F5BE0B" strokeWidth="2" strokeDasharray="12 5" />
      <g transform="translate(358, 72)">
      <circle cx="22" cy="20" r="17" fill="#10B981" stroke="#FFFFFF" strokeWidth="2.5" />
      <path d="M 15 20 L 20 25 L 29 15" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
      </g>
      </g>
      <g className={layer(13)}>
      <rect x="188" y="170" width="120" height="132" fill="#EDE9DF" />
      <rect x="460" y="170" width="112" height="132" fill="#EDE9DF" />
      <rect x="212" y="205" width="72" height="58" fill="#DCEBFA" />
      <rect x="482" y="205" width="68" height="58" fill="#DCEBFA" />
      </g>
      <g className={layer(11, true)}>
      <rect x="200" y="268" width="22" height="16" rx="2" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
      <path d="M 206 284 L 206 298 L 194 298" fill="none" stroke="#2563EB" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M 214 284 L 214 294 L 288 294 L 288 272" fill="none" stroke="#DC2626" strokeWidth="3.2" strokeLinecap="round" />
      <line x1="294" y1="268" x2="294" y2="335" stroke="#475569" strokeWidth="5" />
      </g>
      <g className={layer(12, true)}>
      <rect x="468" y="218" width="14" height="22" rx="2" fill="#F8FAFC" stroke="#191D21" strokeWidth="1.6" />
      <path d="M 475 218 L 475 176 L 525 176" fill="none" stroke="#F59E0B" strokeWidth="2.6" strokeDasharray="5 3" />
      <path d="M 475 218 L 475 182 L 248 182" fill="none" stroke="#F59E0B" strokeWidth="2.4" strokeDasharray="5 3" />
      </g>
      <g className={layer(14)}>
      <rect x="156" y="116" width="448" height="34" rx="2" fill="#FAF8F5" stroke="#191D21" strokeWidth="2" />
      <rect x="156" y="146" width="448" height="12" fill="#191D21" />
      <rect x="455" y="146" width="149" height="12" fill="#F5BE0B" />
      <rect x="312" y="158" width="144" height="144" fill="#EAE2D3" stroke="#C7B9A1" strokeWidth="1.5" />
      <rect x="166" y="158" width="22" height="144" fill="#FAF8F5" stroke="#D6D1C7" />
      <rect x="572" y="158" width="22" height="144" fill="#FAF8F5" stroke="#D6D1C7" />
      <g className={exterior ? undefined : 'lbina-inner-off'}>
      <rect x="188" y="158" width="124" height="144" fill="#FAF8F5" />
      <rect x="456" y="158" width="116" height="144" fill="#FAF8F5" />
      </g>
      </g>
      <g className={layer(15)}>
      <g>
      <rect x="208" y="196" width="80" height="10" rx="1.5" fill="#191D21" />
      <rect x="210" y="206" width="76" height="58" fill="#BAE6FD" stroke="#191D21" strokeWidth="4" />
      <line x1="248" y1="206" x2="248" y2="264" stroke="#191D21" strokeWidth="3" />
      <line x1="218" y1="252" x2="240" y2="216" stroke="#FFFFFF" strokeWidth="2" opacity="0.7" />
      </g>
      <g>
      <rect x="478" y="196" width="76" height="10" rx="1.5" fill="#191D21" />
      <rect x="480" y="206" width="72" height="58" fill="#BAE6FD" stroke="#191D21" strokeWidth="4" />
      <line x1="516" y1="206" x2="516" y2="264" stroke="#191D21" strokeWidth="3" />
      <line x1="488" y1="252" x2="510" y2="216" stroke="#FFFFFF" strokeWidth="2" opacity="0.7" />
      </g>
      <g>
      <rect x="350" y="198" width="68" height="104" rx="2" fill="#272D34" stroke="#191D21" strokeWidth="3.5" />
      <rect x="358" y="206" width="40" height="88" fill="#7C4D2B" />
      <line x1="358" y1="235" x2="398" y2="235" stroke="#191D21" strokeWidth="1.5" />
      <line x1="358" y1="265" x2="398" y2="265" stroke="#191D21" strokeWidth="1.5" />
      <line x1="405" y1="222" x2="405" y2="278" stroke="#F5BE0B" strokeWidth="3.2" strokeLinecap="round" />
      </g>
      </g>
      <g className={layer(16)}>
      <rect x="188" y="293" width="124" height="9" fill="url(#lbina-tilePattern)" stroke="#B8A58B" />
      <rect x="456" y="293" width="116" height="9" fill="url(#lbina-tilePattern)" stroke="#B8A58B" />
      <rect x="206" y="264" width="84" height="5" rx="1" fill="#E6D5B8" stroke="#A69070" />
      <rect x="476" y="264" width="80" height="5" rx="1" fill="#E6D5B8" stroke="#A69070" />
      <rect x="338" y="302" width="92" height="7" rx="1" fill="#EFE3CE" stroke="#9C8869" />
      <rect x="328" y="309" width="112" height="7" rx="1" fill="#E3D2B4" stroke="#9C8869" />
      </g>
      <g className={layer(17, true)}>
      <rect x="189" y="169" width="122" height="9" fill="#FFFFFF" stroke="#CBD5E1" />
      <rect x="457" y="169" width="114" height="9" fill="#FFFFFF" stroke="#CBD5E1" />
      </g>
      <g className={layer(18, true)}>
      <rect x="194" y="271" width="56" height="22" rx="1.5" fill="#334155" />
      <line x1="212" y1="271" x2="212" y2="293" stroke="#1E293B" strokeWidth="1.5" />
      <line x1="231" y1="271" x2="231" y2="293" stroke="#1E293B" strokeWidth="1.5" />
      <rect x="192" y="268" width="60" height="4" rx="1" fill="#FFFFFF" stroke="#CBD5E1" />
      <rect x="462" y="226" width="15" height="67" fill="#B47B48" stroke="#784B25" strokeWidth="1.5" />
      <circle cx="473" cy="260" r="1.8" fill="#F5BE0B" />
      </g>
      <g className={layer(19)}>
      <g className={exterior ? 'lbina-inner-off' : undefined}>
      <circle cx="222" cy="176" r="4" fill="#F5BE0B" />
      <polygon points="218,178 226,178 238,204 206,204" fill="#FDE68A" opacity="0.32" />
      <circle cx="524" cy="176" r="4" fill="#F5BE0B" />
      <polygon points="520,178 528,178 540,204 508,204" fill="#FDE68A" opacity="0.32" />
      <path d="M 222 268 L 222 259 Q 222 254 227 257" fill="none" stroke="#64748B" strokeWidth="2.2" />
      </g>
      <rect x="331" y="216" width="7" height="16" rx="2" fill="#191D21" />
      <polygon points="331,216 338,216 344,202 325,202" fill="#FDE68A" opacity="0.55" />
      <polygon points="331,232 338,232 344,248 325,248" fill="#FDE68A" opacity="0.55" />
      <rect x="430" y="216" width="7" height="16" rx="2" fill="#191D21" />
      <polygon points="430,216 437,216 443,202 424,202" fill="#FDE68A" opacity="0.55" />
      <polygon points="430,232 437,232 443,248 424,248" fill="#FDE68A" opacity="0.55" />
      </g>
      <g className={layer(20)}>
      <rect x="40" y="311" width="680" height="7" rx="3" fill="#10B981" />
      <g transform="translate(88, 224)">
      <path d="M 24 88 L 24 52 Q 24 40 14 32 M 24 54 Q 32 42 38 34" fill="none" stroke="#6B4F35" strokeWidth="5.5" strokeLinecap="round" />
      <circle cx="14" cy="28" r="18" fill="#4D7C5B" />
      <circle cx="34" cy="24" r="20" fill="#5F8D6E" />
      <circle cx="24" cy="14" r="17" fill="#73A182" />
      </g>
      <g transform="translate(622, 272)">
      <rect x="0" y="22" width="38" height="18" rx="3" fill="#FAF8F5" stroke="#191D21" strokeWidth="1.5" />
      <circle cx="12" cy="15" r="11" fill="#10B981" />
      <circle cx="26" cy="13" r="12" fill="#059669" />
      </g>
      <g transform="translate(565, 22)">
      <g className="lbina-pulse">
      <rect x="0" y="0" width="166" height="54" rx="14" fill="#191D21" stroke="#F5BE0B" strokeWidth="3" />
      <circle cx="30" cy="27" r="14" fill="#F5BE0B" />
      <g transform="translate(20, 17) scale(0.84)" fill="none" stroke="#191D21" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8.5 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" />
      <path d="M12 12h9" />
      <path d="M18 12v3" />
      <path d="M15 12v2" />
      </g>
      <text x="104" y="24" textAnchor="middle" fill="#F5BE0B" fontSize="11.5" fontWeight="900">{texts.congrats}</text>
      <text x="104" y="40" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="700">{texts.done}</text>
      </g>
      </g>
      </g>
    </svg>
  )
}
