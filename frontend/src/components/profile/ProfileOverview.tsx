interface ProfileOverviewProps {
  name: string
  email: string
  isAuthenticated: boolean
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "U"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function ProfileOverview({
  name,
  email,
  isAuthenticated,
}: ProfileOverviewProps) {
  return (
    <section
      aria-label="Profile overview"
      className="bg-white border border-[#CBD5E1] rounded-[12px] p-4 sm:p-6 shadow-[0_2px_6px_rgba(15,23,42,0.05)]"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 rounded-full bg-[#E2DFFF] text-[#1D00A5] flex items-center justify-center flex-shrink-0 border border-[#4F46E5]/15">
            <span className="text-[20px] leading-7 font-semibold tracking-[-0.25px]">
              {getInitials(name)}
            </span>
          </div>

          <div className="flex flex-col gap-1 min-w-0">
            <h2 className="text-[20px] leading-7 tracking-[-0.25px] font-semibold text-[#0F172A] truncate">
              {name}
            </h2>
            <p className="text-[14px] leading-5 text-[#475569] truncate">
              {email}
            </p>
          </div>
        </div>

        <div className="self-start sm:self-center flex-shrink-0">
          <span
            role="status"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#C5FFC8]/70 text-[#002109]"
          >
            <span
              className="w-1.5 h-1.5 rounded-full bg-[#006E2D]"
              aria-hidden="true"
            />
            <span className="text-[12px] font-semibold leading-[14px] tracking-[0.2px]">
              {isAuthenticated ? "Active Account" : "Inactive"}
            </span>
          </span>
        </div>
      </div>
    </section>
  )
}
