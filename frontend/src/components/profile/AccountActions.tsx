import { Loader2, LogOut, UserCog } from "lucide-react"

interface AccountActionsProps {
  isLoggingOut: boolean
  logoutError: string | null
  onLogout: () => void
}

export function AccountActions({
  isLoggingOut,
  logoutError,
  onLogout,
}: AccountActionsProps) {
  return (
    <section
      aria-label="Account actions"
      className="bg-white border border-[#CBD5E1] rounded-[12px] p-4 sm:p-6 shadow-[0_2px_6px_rgba(15,23,42,0.05)] flex flex-col gap-4"
    >
      <div className="flex items-center gap-2.5 pb-4 border-b border-[#E2E8F0]">
        <UserCog className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />
        <h2 className="text-[18px] leading-[26px] tracking-[-0.15px] font-semibold text-[#0F172A]">
          Account Actions
        </h2>
      </div>

      {logoutError && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-[8px] bg-[#FFDAD6] border border-[#BF0715]/20 text-[#410002] text-[13px] font-medium"
        >
          {logoutError}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <span className="text-[14px] font-medium leading-5 text-[#0F172A]">
            Sign out of ContractIQ
          </span>
          <span className="text-[13px] leading-[18px] text-[#475569]">
            End your current authenticated session on this browser.
          </span>
        </div>

        <button
          type="button"
          onClick={onLogout}
          disabled={isLoggingOut}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[8px] border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#0F172A] shadow-sm focus-visible:outline-2 focus-visible:outline-[#4F46E5] disabled:opacity-60 transition-colors duration-150 self-start sm:self-center flex-shrink-0 text-[14px] font-medium leading-5 cursor-pointer"
        >
          {isLoggingOut ? (
            <Loader2
              className="w-[18px] h-[18px] animate-spin text-[#475569]"
              aria-hidden="true"
            />
          ) : (
            <LogOut
              className="w-[18px] h-[18px] text-[#475569]"
              aria-hidden="true"
            />
          )}
          <span>{isLoggingOut ? "Logging out..." : "Log out"}</span>
        </button>
      </div>
    </section>
  )
}
