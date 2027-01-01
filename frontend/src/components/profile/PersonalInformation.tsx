import { User } from "lucide-react"

interface PersonalInformationProps {
  name: string
  email: string
  createdAt?: string
}

function formatMemberSince(dateStr?: string): string {
  if (!dateStr) return "Unavailable"
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return "Unavailable"
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date)
}

export function PersonalInformation({
  name,
  email,
  createdAt,
}: PersonalInformationProps) {
  return (
    <section
      aria-label="Personal information"
      className="bg-white border border-[#CBD5E1] rounded-[12px] p-4 sm:p-6 shadow-[0_2px_6px_rgba(15,23,42,0.05)] flex flex-col gap-4 sm:gap-5"
    >
      <div className="flex items-center gap-2.5 pb-4 border-b border-[#E2E8F0]">
        <User className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />
        <h2 className="text-[18px] leading-[26px] tracking-[-0.15px] font-semibold text-[#0F172A]">
          Personal Information
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        <div className="flex flex-col gap-1.5 min-w-0">
          <span className="text-[12px] font-medium leading-4 tracking-[0.1px] text-[#475569]">
            Full Name
          </span>
          <div className="rounded-[8px] border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-[14px] leading-5 text-[#0F172A] break-words [overflow-wrap:anywhere]">
            {name}
          </div>
        </div>

        <div className="flex flex-col gap-1.5 min-w-0">
          <span className="text-[12px] font-medium leading-4 tracking-[0.1px] text-[#475569]">
            Email Address
          </span>
          <div className="rounded-[8px] border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-[14px] leading-5 text-[#0F172A] break-all">
            {email}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium leading-4 tracking-[0.1px] text-[#475569]">
            Member Since
          </span>
          <div className="rounded-[8px] border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-[14px] leading-5 text-[#0F172A]">
            {formatMemberSince(createdAt)}
          </div>
        </div>
      </div>
    </section>
  )
}
