import type { ReactNode } from "react"
import { Link } from "react-router-dom"
import { Quote, Search, ShieldAlert, ShieldCheck } from "lucide-react"

interface AuthLayoutProps {
  subtitle: string
  illustration: ReactNode
  children: ReactNode
}

export function AuthLayout({
  subtitle,
  illustration,
  children,
}: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] grid grid-cols-1 md:grid-cols-12 animate-page-fade">
      {/* LEFT SECTION: Brand, Headline & Animated AI Document Illustration */}
      <section
        aria-label="ContractIQ Overview"
        className="md:col-span-6 lg:col-span-6 relative overflow-hidden bg-[#F1F5F9]/70 border-b md:border-b-0 md:border-r border-[#E2E8F0] flex flex-col justify-between p-6 sm:p-8 lg:p-12"
      >
        {/* Subtle Animated Decorative Background Elements (Indigo & Teal) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute -top-20 -left-20 w-72 h-72 rounded-full bg-[#E2DFFF]/45 animate-subtle-orbit" />
          <div
            className="absolute -bottom-24 -right-16 w-80 h-80 rounded-full bg-[#9CF2E8]/40 animate-subtle-orbit"
            style={{ animationDelay: "2.5s" }}
          />
          <svg
            className="hidden md:block absolute inset-0 w-full h-full opacity-40"
            viewBox="0 0 600 800"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <pattern
                id="auth-dot-grid"
                width="28"
                height="28"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="2" cy="2" r="1.2" fill="#CBD5E1" />
              </pattern>
            </defs>
            <rect width="600" height="800" fill="url(#auth-dot-grid)" />
            <path
              d="M90 340 C 170 290, 220 390, 305 345"
              stroke="#4F46E5"
              strokeOpacity="0.32"
              strokeWidth="1.5"
              className="animate-dash-flow"
            />
            <path
              d="M310 470 C 390 435, 440 505, 515 450"
              stroke="#006A63"
              strokeOpacity="0.35"
              strokeWidth="1.5"
              className="animate-dash-flow"
            />
            <circle cx="90" cy="340" r="4" fill="#4F46E5" fillOpacity="0.45" />
            <circle cx="515" cy="450" r="4" fill="#006A63" fillOpacity="0.5" />
          </svg>
        </div>

        {/* Top Brand Mark */}
        <div className="relative z-10 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-lg bg-[#4F46E5] text-white flex items-center justify-center shadow-sm transition-transform duration-150 ease-out group-hover:scale-105">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col">
              <span className="text-[16px] leading-[24px] tracking-[-0.1px] font-semibold text-[#0F172A]">
                ContractIQ
              </span>
              <span className="text-[12px] leading-[14px] tracking-[0.2px] font-semibold text-[#475569]">
                Legal AI Workspace
              </span>
            </div>
          </Link>
          <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#E2E8F0] shadow-sm">
            <ShieldCheck
              className="w-3.5 h-3.5 text-[#006A63]"
              aria-hidden="true"
            />
            <span className="text-[12px] leading-[14px] tracking-[0.2px] font-semibold text-[#475569]">
              SOC 2 Type II
            </span>
          </div>
        </div>

        {/* Center: Headline + Floating AI Document Analysis Illustration */}
        <div className="relative z-10 my-6 md:my-8 flex flex-col gap-6 lg:gap-8">
          <div className="flex flex-col gap-3 max-w-lg">
            <h1 className="text-[28px] leading-[34px] tracking-[-0.5px] lg:text-[36px] lg:leading-[44px] lg:tracking-[-0.75px] font-bold text-[#0F172A] text-balance">
              Understand Your Contracts with Confidence.
            </h1>
            <p className="text-[14px] leading-[20px] lg:text-[16px] lg:leading-[24px] text-[#475569] text-pretty max-w-prose">
              {subtitle}
            </p>
          </div>

          <div className="hidden md:block relative pt-2 pb-4 max-w-lg">
            {illustration}
          </div>
        </div>

        {/* Bottom Supporting Capabilities Strip */}
        <div className="relative z-10 hidden md:flex items-center flex-wrap gap-x-6 gap-y-2 pt-4 border-t border-[#E2E8F0]">
          <div className="flex items-center gap-2">
            <Search
              className="w-[18px] h-[18px] text-[#4F46E5]"
              aria-hidden="true"
            />
            <span className="text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#475569]">
              Semantic RAG Search
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldAlert
              className="w-[18px] h-[18px] text-[#006A63]"
              aria-hidden="true"
            />
            <span className="text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#475569]">
              Automated Risk Detection
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Quote
              className="w-[18px] h-[18px] text-[#4F46E5]"
              aria-hidden="true"
            />
            <span className="text-[12px] leading-[16px] tracking-[0.1px] font-medium text-[#475569]">
              Direct Page Citations
            </span>
          </div>
        </div>
      </section>

      {/* RIGHT SECTION: Authentication Card */}
      <main className="md:col-span-6 lg:col-span-6 flex items-center justify-center p-6 sm:p-8 lg:p-12 bg-[#F8FAFC]">
        <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-[12px] shadow-sm p-6 sm:p-8 animate-form-slide">
          {children}
        </div>
      </main>
    </div>
  )
}
