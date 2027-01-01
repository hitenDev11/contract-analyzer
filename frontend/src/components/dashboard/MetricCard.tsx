import type { ReactNode } from "react"
import { Link } from "react-router-dom"
import { cn } from "../../lib/utilis"

interface MetricCardProps {
  title: string
  value: number | string
  icon: ReactNode
  iconContainerClassName?: string
  metaText?: string
  metaClassName?: string
  metaLinkTo?: string
  loading?: boolean
}

export function MetricCard({
  title,
  value,
  icon,
  iconContainerClassName,
  metaText,
  metaClassName,
  metaLinkTo,
  loading = false,
}: MetricCardProps) {
  return (
    <article className="h-full bg-white border border-[#E2E8F0] rounded-[12px] p-4 sm:p-6 shadow-sm flex flex-col justify-between gap-2.5 sm:gap-4">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] sm:text-[14px] font-medium leading-5 text-[#475569]">
          {title}
        </h2>
        <div
          className={cn(
            "w-8 h-8 sm:w-9 sm:h-9 rounded-[8px] flex items-center justify-center flex-shrink-0",
            iconContainerClassName
          )}
        >
          {icon}
        </div>
      </header>

      {loading ? (
        <div className="flex items-center justify-between gap-3">
          <div className="h-8 sm:h-10 w-14 sm:w-16 rounded-[8px] bg-[#E2E8F0] animate-pulse" />
          <div className="h-4 w-20 sm:w-24 rounded-[6px] bg-[#F1F5F9] animate-pulse" />
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="text-[28px] leading-9 sm:text-[36px] sm:leading-[44px] tracking-[-0.75px] font-bold text-[#0F172A] tabular-nums">
            {value}
          </p>
          {metaText &&
            (metaLinkTo ? (
              <Link
                to={metaLinkTo}
                className={cn(
                  "text-[12px] font-medium leading-4 hover:underline tabular-nums",
                  metaClassName
                )}
              >
                {metaText}
              </Link>
            ) : (
              <span
                className={cn(
                  "text-[12px] font-medium leading-4 tabular-nums",
                  metaClassName
                )}
              >
                {metaText}
              </span>
            ))}
        </div>
      )}
    </article>
  )
}
