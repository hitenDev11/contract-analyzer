import { Lock, Shield, ShieldCheck } from "lucide-react"

interface AccountSecurityProps {
  isAuthenticated: boolean
}

export function AccountSecurity({ isAuthenticated }: AccountSecurityProps) {
  return (
    <section
      aria-label="Account security"
      className="bg-white border border-[#CBD5E1] rounded-[12px] p-4 sm:p-6 shadow-[0_2px_6px_rgba(15,23,42,0.05)] flex flex-col gap-4 sm:gap-5"
    >
      <div className="flex items-center gap-2.5 pb-4 border-b border-[#E2E8F0]">
        <Shield className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />
        <h2 className="text-[18px] leading-[26px] tracking-[-0.15px] font-semibold text-[#0F172A]">
          Account Security
        </h2>
      </div>

      <div className="flex flex-col divide-y divide-[#E2E8F0]">
        {/* Password Row */}
        <div className="pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-[8px] bg-[#E2DFFF]/50 text-[#4F46E5] flex items-center justify-center flex-shrink-0 mt-0.5">
              <Lock className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-[14px] font-medium leading-5 text-[#0F172A]">
                Password
              </span>
              <span className="text-[13px] leading-[18px] text-[#475569]">
                Keep your account secure.
              </span>
            </div>
          </div>

          <span
            className="font-mono text-[13px] leading-[18px] font-medium text-[#475569] tracking-widest self-start sm:self-center pl-12 sm:pl-0"
            aria-label="Password configured"
          >
            ••••••••••••
          </span>
        </div>

        {/* Current Session Row */}
        <div className="pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-[8px] bg-[#C5FFC8]/60 text-[#002109] flex items-center justify-center flex-shrink-0 mt-0.5">
              <ShieldCheck className="w-[18px] h-[18px]" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-[14px] font-medium leading-5 text-[#0F172A]">
                Current Session
              </span>
              <span className="text-[13px] leading-[18px] text-[#475569]">
                You are currently signed in to ContractIQ.
              </span>
            </div>
          </div>

          <span
            role="status"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#C5FFC8]/70 text-[#002109] self-start sm:self-center ml-12 sm:ml-0 flex-shrink-0"
          >
            <span
              className="w-1.5 h-1.5 rounded-full bg-[#006E2D]"
              aria-hidden="true"
            />
            <span className="text-[12px] font-semibold leading-[14px] tracking-[0.2px]">
              {isAuthenticated ? "Active" : "Signed Out"}
            </span>
          </span>
        </div>
      </div>
    </section>
  )
}
