import { ArrowRight, CheckCircle2, Lock, Receipt } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { ErrorPopup } from './ErrorPopup.tsx';

interface LandingPageProps {
  onSignIn: () => Promise<void>;
  authError: string | null;
}

type UseCaseKey = 'agencies' | 'retainers' | 'portal';

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

const USE_CASES: Record<
  UseCaseKey,
  {
    index: string;
    label: string;
    title: string;
    description: string;
    highlights: string[];
    previewTitle: string;
    previewAmount: string;
    previewCode: string;
  }
> = {
  agencies: {
    index: '01.',
    label: 'Agencies & Studios',
    title: 'Agencies & Studios',
    description:
      'Draft milestone invoices in a split-screen editor with your uploaded brand logo, tax rates, and discounts, while watching the A4 client sheet update on every keystroke.',
    highlights: [
      'Auto-incrementing invoice numbers for every billing year',
      'Saved client directory with synced Paystack customer profiles',
      'Instant vector PDF downloads for client procurement teams',
    ],
    previewTitle: 'Q4 Brand Architecture & Web Build',
    previewAmount: '₦1,450,000.00',
    previewCode: 'INV-2026-014',
  },
  retainers: {
    index: '02.',
    label: 'Cross-Border Consultants',
    title: 'Multi-Currency Billing',
    description:
      'Switch effortlessly between NGN, GHS, KES, ZAR, and USD. Every line item, discount, and tax percentage is calculated accurately before syncing to Paystack.',
    highlights: [
      'Deterministic currency math prevents rounding drift',
      'Percentage or fixed-amount discounts reflected cleanly',
      'Automatic overdue status tracking past the due date',
    ],
    previewTitle: 'Monthly Product Advisory Retainer',
    previewAmount: '$3,200.00',
    previewCode: 'INV-2026-015',
  },
  portal: {
    index: '03.',
    label: 'Public Client Portal',
    title: 'Frictionless Online Settlement',
    description:
      'Share a direct client invoice link where customers inspect itemized charges, export a PDF receipt, and pay with Paystack without creating an account.',
    highlights: [
      'Zero-login public invoice view on desktop and mobile',
      'Live Paystack checkout plus built-in test mode preview',
      'Automatic Paid stamp & timestamp on payment confirmation',
    ],
    previewTitle: 'Invoice Paid · Verified Receipt',
    previewAmount: 'GH₵ 18,500.00',
    previewCode: 'INV-2026-016',
  },
};

export function LandingPage({ onSignIn, authError }: LandingPageProps) {
  const [activeUseCase, setActiveUseCase] = useState<UseCaseKey>('agencies');
  const [signingIn, setSigningIn] = useState(false);
  const [popupError, setPopupError] = useState<string | null>(null);

  useEffect(() => {
    if (authError) {
      setPopupError(authError);
    }
  }, [authError]);

  const handleLaunch = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } catch (err) {
      setPopupError(
        err instanceof Error ? err.message : 'Unable to complete Google Sign-In.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const currentCase = USE_CASES[activeUseCase];

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F7F7F5] text-[#171726]">
        {/* Fixed Top Navigation Bar: Strict 3-Zone Contract */}
        <header className="fixed top-0 inset-x-0 z-40 h-16 bg-[#F7F7F5]/90 backdrop-blur-md border-b border-slate-200/70">
          <div className="max-w-[1200px] h-full mx-auto px-6 flex items-center justify-between gap-8">
            <a
              href="/"
              className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-[#171726] whitespace-nowrap shrink-0"
            >
              <span className="h-6 w-6 rounded-md bg-[#171726] text-white flex items-center justify-center">
                <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="font-display">LedgerPay</span>
            </a>

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={() => scrollToSection('overview')}
                className="hover:text-[#171726] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('capabilities')}
                className="hover:text-[#171726] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Capabilities
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('use-cases')}
                className="hover:text-[#171726] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Use Cases
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('get-started')}
                className="hover:text-[#171726] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Security
              </button>
            </nav>

            <div className="shrink-0">
              <button
                type="button"
                disabled={signingIn}
                onClick={handleLaunch}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#171726] hover:bg-[#25243d] rounded-full transition-all duration-150 active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {signingIn ? 'Connecting...' : 'Launch Workspace'}
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-[1200px] mx-auto px-6 pt-24 space-y-24 pb-20">
          {/* Hero Framed Atmospheric Banner */}
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="relative rounded-[28px] overflow-hidden border border-slate-200/80 bg-gradient-to-b from-[#EAEFFF] via-[#DCE2FA] to-[#1A1836]"
          >
            <div className="relative z-10 pt-14 sm:pt-20 pb-8 px-6 text-center max-w-2xl mx-auto">
              <motion.div
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.35, delay: 0.05, ease: EASE_OUT_EXPO }}
                className="inline-flex items-center justify-center h-9 w-9 rounded-full bg-white/75 border border-indigo-200/70 text-[#171726] mb-5"
              >
                <Receipt className="h-4 w-4" aria-hidden="true" />
              </motion.div>
              <h1 className="font-display text-[clamp(2.25rem,4.6vw,3.75rem)] font-semibold tracking-tight leading-[1.08] text-[#171726] [text-wrap:balance]">
                Where Invoices Settle
              </h1>
              <p className="mt-4 text-sm sm:text-base text-slate-700 leading-relaxed max-w-lg mx-auto">
                A structured invoicing workspace integrated with the Paystack Payment Request
                platform for instant client links, PDF receipts, and automatic payment confirmation.
              </p>
              <div className="mt-7">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={handleLaunch}
                  className="px-7 py-3 text-xs sm:text-sm font-semibold text-white bg-[#11111B] hover:bg-[#232238] rounded-full transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {signingIn ? 'Signing in...' : 'Start Invoicing'}
                </button>
              </div>
            </div>

            {/* Tailored Architectural Horizon & Sculpted Currency Medallions */}
            <div className="relative mt-4 h-64 sm:h-80 w-full select-none overflow-hidden">
              <svg
                viewBox="0 0 1200 340"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="absolute inset-0 w-full h-full object-cover"
                preserveAspectRatio="xMidYMax slice"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="coinLeft" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#E4E9FF" />
                    <stop offset="55%" stopColor="#949CE2" />
                    <stop offset="100%" stopColor="#3B3873" />
                  </linearGradient>
                  <linearGradient id="coinRight" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#F0F4FF" />
                    <stop offset="50%" stopColor="#858DD8" />
                    <stop offset="100%" stopColor="#2A2759" />
                  </linearGradient>
                  <linearGradient id="ridgeBack" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4D488C" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#191734" />
                  </linearGradient>
                  <linearGradient id="ridgeFront" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#292652" />
                    <stop offset="100%" stopColor="#121024" />
                  </linearGradient>
                </defs>

                <ellipse cx="600" cy="250" rx="540" ry="120" fill="#B8C2F5" fillOpacity="0.35" />

                <g transform="translate(215, 75)">
                  <circle cx="95" cy="95" r="92" fill="#2A2759" />
                  <circle
                    cx="88"
                    cy="92"
                    r="90"
                    fill="url(#coinLeft)"
                    stroke="#F3F5FF"
                    strokeWidth="1.5"
                    strokeOpacity="0.65"
                  />
                  <circle
                    cx="88"
                    cy="92"
                    r="74"
                    stroke="#312D63"
                    strokeOpacity="0.3"
                    strokeWidth="1.5"
                  />
                  <text
                    x="88"
                    y="112"
                    textAnchor="middle"
                    fill="#23204E"
                    fillOpacity="0.55"
                    fontSize="58"
                    fontWeight="700"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    ₦
                  </text>
                </g>

                <g transform="translate(805, 62)">
                  <circle cx="105" cy="105" r="102" fill="#201D47" />
                  <circle
                    cx="96"
                    cy="102"
                    r="99"
                    fill="url(#coinRight)"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                    strokeOpacity="0.7"
                  />
                  <circle
                    cx="96"
                    cy="102"
                    r="82"
                    stroke="#2D295E"
                    strokeOpacity="0.28"
                    strokeWidth="1.5"
                  />
                  <text
                    x="96"
                    y="124"
                    textAnchor="middle"
                    fill="#23204E"
                    fillOpacity="0.55"
                    fontSize="60"
                    fontWeight="700"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    $
                  </text>
                </g>

                <path
                  d="M0 235 C 180 155, 340 165, 510 235 C 680 300, 860 155, 1200 225 L 1200 340 L 0 340 Z"
                  fill="url(#ridgeBack)"
                />
                <path
                  d="M0 265 C 210 205, 420 275, 630 235 C 830 198, 1020 225, 1200 268 L 1200 340 L 0 340 Z"
                  fill="url(#ridgeFront)"
                />
              </svg>

              {/* Floating Live Settlement Card anchored cleanly in the horizon */}
              <div className="relative z-10 h-full flex items-end justify-center px-4 pb-6">
                <motion.div
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.14, ease: EASE_OUT_EXPO }}
                  className="w-full max-w-md bg-white/95 backdrop-blur-sm border border-indigo-100 rounded-2xl p-4 sm:p-5 shadow-xl flex items-center justify-between gap-4 transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500">
                      <span>INV-2026-014</span>
                      <span aria-hidden="true">·</span>
                      <span>Paystack Request</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-[#171726] truncate">
                      Northstar Design Systems
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm sm:text-base font-bold text-[#171726] tabular-nums">
                      ₦840,000.00
                    </p>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 mt-0.5">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      <span>Paid &amp; Verified</span>
                    </span>
                  </div>
                </motion.div>
              </div>
            </div>
          </motion.section>

          {/* Section 2: Editorial Overview Split */}
          <motion.section
            id="overview"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
            className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start pt-4"
          >
            <div className="lg:col-span-5 space-y-5">
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#171726] [text-wrap:balance]">
                What is LedgerPay?
              </h2>
              <div>
                <button
                  type="button"
                  onClick={() => scrollToSection('capabilities')}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#1E1C36] hover:bg-[#2c2a4d] rounded-full transition-all duration-150 active:scale-[0.98] cursor-pointer"
                >
                  Explore capabilities
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <p className="text-lg sm:text-[21px] leading-[1.55] text-slate-700 font-normal">
                LedgerPay is an invoicing and online collection workspace built on Paystack Payment
                Requests—letting teams build itemized invoices with live previews, export clean
                PDFs, and receive verified payouts through a single shareable link.
              </p>
            </div>
          </motion.section>

          {/* Section 3: Asymmetric 3-Card Bento Grid */}
          <motion.section
            id="capabilities"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-4"
          >
            {/* Wide Feature Card */}
            <div className="lg:col-span-6 rounded-2xl bg-gradient-to-br from-[#DEE4FF] via-[#CBD3FA] to-[#B7C1F6] p-7 sm:p-8 flex flex-col justify-between min-h-[270px] relative overflow-hidden border border-indigo-200/70 transition-transform duration-200 ease-out hover:-translate-y-1">
              <div className="relative z-10 max-w-sm">
                <h3 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#171726]">
                  Payment links that convert
                </h3>
                <p className="mt-4 text-sm text-slate-700 leading-relaxed">
                  Every finalized invoice registers your client with Paystack and generates a hosted
                  payment request link—or runs cleanly in built-in test mode before live keys are
                  set.
                </p>
              </div>

              <svg
                viewBox="0 0 220 180"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-44 h-36 self-end -mb-4 -mr-4 pointer-events-none select-none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="bentoCoin" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#F5F7FF" />
                    <stop offset="60%" stopColor="#8C94DF" />
                    <stop offset="100%" stopColor="#2F2C63" />
                  </linearGradient>
                </defs>
                <rect
                  x="110"
                  y="18"
                  width="82"
                  height="104"
                  rx="10"
                  fill="#FFFFFF"
                  fillOpacity="0.88"
                  stroke="#8E96DF"
                  strokeWidth="1.2"
                />
                <rect x="124" y="36" width="38" height="6" rx="3" fill="#1E1C36" fillOpacity="0.75" />
                <rect x="124" y="50" width="54" height="4" rx="2" fill="#94A3B8" fillOpacity="0.6" />
                <rect x="124" y="60" width="46" height="4" rx="2" fill="#94A3B8" fillOpacity="0.6" />
                <rect x="124" y="84" width="54" height="18" rx="9" fill="#171726" />
                <circle cx="82" cy="126" r="46" fill="#2A2759" />
                <circle
                  cx="77"
                  cy="124"
                  r="45"
                  fill="url(#bentoCoin)"
                  stroke="#FFFFFF"
                  strokeOpacity="0.65"
                />
                <text
                  x="77"
                  y="138"
                  textAnchor="middle"
                  fill="#201D47"
                  fillOpacity="0.65"
                  fontSize="34"
                  fontWeight="700"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  ₦
                </text>
              </svg>
            </div>

            {/* Dark Card 1 */}
            <div className="lg:col-span-3 rounded-2xl bg-[#1E1C36] text-white p-7 flex flex-col justify-between min-h-[270px] transition-transform duration-200 ease-out hover:-translate-y-1">
              <h3 className="font-display text-xl font-semibold tracking-tight leading-snug">
                Five currencies,
                <br />
                exact totals
              </h3>
              <p className="mt-6 text-xs sm:text-sm text-slate-300 leading-relaxed">
                Bill in NGN, GHS, KES, ZAR, or USD. Line items, tax rates, and discounts calculate
                accurately down to the smallest currency unit.
              </p>
            </div>

            {/* Dark Card 2 */}
            <div className="lg:col-span-3 rounded-2xl bg-[#1E1C36] text-white p-7 flex flex-col justify-between min-h-[270px] transition-transform duration-200 ease-out hover:-translate-y-1">
              <h3 className="font-display text-xl font-semibold tracking-tight leading-snug">
                100% verified
                <br />
                settlements
              </h3>
              <p className="mt-6 text-xs sm:text-sm text-slate-300 leading-relaxed">
                Every payment notification is cryptographically verified before stamping your invoice
                as Paid with an instant receipt.
              </p>
            </div>
          </motion.section>

          {/* Section 4: Payment Rails & Supported Currencies Strip */}
          <motion.section
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
            className="py-4 border-y border-slate-200/80 flex flex-col md:flex-row md:items-center md:justify-between gap-6"
          >
            <p className="text-xs text-slate-500 max-w-[220px] leading-relaxed">
              Built for dependable client billing and automated settlement tracking.
            </p>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3 text-xs sm:text-sm font-semibold text-slate-400 tracking-tight">
              <span>Paystack Checkout</span>
              <span>Cloud Persistence</span>
              <span>Vector PDF Export</span>
              <span>Signed Receipts</span>
              <span className="font-mono text-xs">NGN · GHS · KES · ZAR · USD</span>
            </div>
          </motion.section>

          {/* Section 5: Asymmetric Use Cases Showcase */}
          <motion.section
            id="use-cases"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start"
          >
            <div className="lg:col-span-5 space-y-6">
              <div>
                <p className="text-xs font-medium text-slate-500 mb-2">LedgerPay in Action</p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#171726]">
                  Use cases
                </h2>
                <p className="mt-3 text-sm text-slate-600 leading-relaxed max-w-md">
                  Tailored workflows for service studios, consultants, and finance operators who
                  need dependable invoicing and real-time settlement tracking.
                </p>
              </div>

              <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                {(Object.keys(USE_CASES) as UseCaseKey[]).map((key) => {
                  const item = USE_CASES[key];
                  const active = activeUseCase === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveUseCase(key)}
                      className={`w-full py-3.5 px-2 flex items-center justify-between text-left transition-colors duration-150 cursor-pointer ${
                        active ? 'text-[#171726]' : 'text-slate-500 hover:text-[#171726]'
                      }`}
                    >
                      <span className="text-sm font-medium">
                        <span className="font-mono text-xs text-slate-400 mr-2.5">
                          {item.index}
                        </span>
                        {item.label}
                      </span>
                      <ArrowRight
                        className={`h-4 w-4 transition-transform duration-150 ${
                          active ? 'translate-x-1 text-[#171726]' : 'opacity-40'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Large White Showcase Card with Smooth Tab Transitions */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl overflow-hidden flex flex-col justify-between min-h-[420px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeUseCase}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                  className="flex flex-col justify-between flex-1"
                >
                  <div className="p-7 sm:p-9 space-y-5">
                    <div className="space-y-2.5">
                      <h3 className="font-display text-2xl font-semibold tracking-tight text-[#171726]">
                        {currentCase.title}
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
                        {currentCase.description}
                      </p>
                    </div>

                    <ul className="space-y-2 text-xs sm:text-sm text-slate-700">
                      {currentCase.highlights.map((pt) => (
                        <li key={pt} className="flex items-start gap-2.5">
                          <CheckCircle2
                            className="h-4 w-4 text-[#171726] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={handleLaunch}
                        className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#171726] hover:text-[#25243d] hover:underline transition-colors duration-150 cursor-pointer"
                      >
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        <span>Open Workspace</span>
                      </button>
                    </div>
                  </div>

                  <div className="relative bg-gradient-to-t from-[#E2E7FD] via-[#F3F5FE] to-white pt-6 px-7 sm:px-9 pb-0 overflow-hidden border-t border-slate-100">
                    <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
                      <div className="bg-white border border-slate-200 rounded-t-xl p-4 sm:p-5 w-full sm:w-72 shadow-xs">
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                          <span>{currentCase.previewCode}</span>
                          <span>Live Sheet</span>
                        </div>
                        <p className="mt-2 text-sm font-semibold text-[#171726] truncate">
                          {currentCase.previewTitle}
                        </p>
                        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
                          <span className="text-xs text-slate-500">Total Due</span>
                          <span className="font-mono text-sm font-bold text-[#171726] tabular-nums">
                            {currentCase.previewAmount}
                          </span>
                        </div>
                      </div>

                      <svg
                        viewBox="0 0 240 150"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        className="w-52 h-32 shrink-0 self-end pointer-events-none select-none hidden sm:block"
                        aria-hidden="true"
                      >
                        <defs>
                          <linearGradient id="pillarGrad" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor="#FFFFFF" />
                            <stop offset="55%" stopColor="#C3CBF5" />
                            <stop offset="100%" stopColor="#7C85D1" />
                          </linearGradient>
                        </defs>
                        <polygon
                          points="120,16 32,62 208,62"
                          fill="url(#pillarGrad)"
                          stroke="#9DA6E8"
                        />
                        <polygon points="120,28 56,56 184,56" fill="#E8ECFF" />
                        <rect x="40" y="62" width="160" height="10" fill="#B6BFF2" />
                        <rect x="52" y="72" width="18" height="62" fill="url(#pillarGrad)" />
                        <rect x="90" y="72" width="18" height="62" fill="url(#pillarGrad)" />
                        <rect x="132" y="72" width="18" height="62" fill="url(#pillarGrad)" />
                        <rect x="170" y="72" width="18" height="62" fill="url(#pillarGrad)" />
                        <rect x="34" y="134" width="172" height="16" rx="2" fill="#8C95DF" />
                      </svg>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.section>

          {/* Section 6: Clean Conversion & Security Section */}
          <motion.section
            id="get-started"
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="scroll-mt-24 rounded-3xl bg-[#171726] text-white p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8"
          >
            <div className="space-y-3 max-w-xl">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-indigo-300">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Verified Payment Security</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight [text-wrap:balance]">
                Ready to streamline how your clients view and pay invoices?
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                All payment keys remain protected on the server, every account is secured with
                Google Sign-In, and every settlement is verified before your invoice updates to
                Paid.
              </p>
            </div>

            <div className="shrink-0">
              <button
                type="button"
                disabled={signingIn}
                onClick={handleLaunch}
                className="px-7 py-3 text-xs sm:text-sm font-semibold text-[#171726] bg-white hover:bg-indigo-50 rounded-full transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {signingIn ? 'Connecting...' : 'Create Your First Invoice'}
              </button>
            </div>
          </motion.section>
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-slate-200/80 bg-white/60">
          <div className="max-w-[1200px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <div className="flex items-center gap-2 font-semibold text-[#171726]">
              <Receipt className="h-4 w-4" aria-hidden="true" />
              <span>LedgerPay</span>
            </div>
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => scrollToSection('overview')}
                className="hover:text-[#171726] cursor-pointer"
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('capabilities')}
                className="hover:text-[#171726] cursor-pointer"
              >
                Capabilities
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('use-cases')}
                className="hover:text-[#171726] cursor-pointer"
              >
                Use Cases
              </button>
              <button
                type="button"
                onClick={handleLaunch}
                className="hover:text-[#171726] font-medium cursor-pointer"
              >
                Sign In
              </button>
            </div>
            <p>Paystack Payment Request Invoicing</p>
          </div>
        </footer>

        <ErrorPopup
          open={Boolean(popupError)}
          title="Sign-In Error"
          message={popupError}
          onClose={() => setPopupError(null)}
        />
      </div>
    </MotionConfig>
  );
}
