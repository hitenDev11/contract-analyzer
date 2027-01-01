import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { FileText, MoreVertical, Trash2 } from "lucide-react"

import { cn } from "../../lib/utilis"
import { ContractSelector } from "./ContractSelector"
import type { ContractSummary } from "../../types/contract.types"

interface ChatHeaderProps {
  contracts: ContractSummary[]
  selectedContract: ContractSummary | null
  selectedContractId: string
  contractsLoading: boolean
  isSending: boolean
  hasMessages: boolean
  isClearing: boolean
  isMobileKeyboardOpen?: boolean
  onSelectContract: (contractId: string) => void
  onClearChat: () => void
}

export function ChatHeader({
  contracts,
  selectedContract,
  selectedContractId,
  contractsLoading,
  isSending,
  hasMessages,
  isClearing,
  isMobileKeyboardOpen = false,
  onSelectContract,
  onClearChat,
}: ChatHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const mobileMenuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!mobileMenuOpen) return

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        mobileMenuRef.current &&
        !mobileMenuRef.current.contains(event.target as Node)
      ) {
        setMobileMenuOpen(false)
      }
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false)
      }
    }

    document.addEventListener("mousedown", handleOutsideClick)
    window.addEventListener("keydown", handleEscape)
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick)
      window.removeEventListener("keydown", handleEscape)
    }
  }, [mobileMenuOpen])

  return (
    <header
      className={cn(
        "bg-white border border-[#E2E8F0] rounded-[12px] shadow-sm transition-all duration-150",
        isMobileKeyboardOpen
          ? "px-2.5 py-1.5 lg:px-5 lg:py-4"
          : "px-3 py-2 lg:px-5 lg:py-4"
      )}
    >
      {/* Desktop Header (lg+): Unchanged */}
      <div className="hidden lg:flex lg:items-center lg:justify-between gap-3">
        <div className="flex flex-col gap-0.5 min-w-0">
          <h1 className="text-[20px] leading-7 tracking-[-0.25px] font-semibold text-[#0F172A]">
            AI Contract Chat
          </h1>
          <p className="text-[13px] leading-[18px] text-[#475569] truncate">
            {selectedContract
              ? `Grounded Q&A for ${selectedContract.fileName}`
              : "Ask questions grounded in your uploaded contract."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ContractSelector
            contracts={contracts}
            selectedContractId={selectedContractId}
            loading={contractsLoading}
            disabled={isSending || isClearing}
            onSelect={onSelectContract}
          />

          {selectedContractId && (
            <Link
              to={`/contracts/${selectedContractId}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition-colors duration-150 whitespace-nowrap"
            >
              <FileText
                className="w-4 h-4 text-[#4F46E5]"
                aria-hidden="true"
              />
              <span>Details</span>
            </Link>
          )}

          {hasMessages && selectedContractId && (
            <button
              type="button"
              onClick={onClearChat}
              disabled={isSending || isClearing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] font-medium text-[#BF0715] hover:bg-[#FFDAD6]/40 disabled:opacity-50 transition-colors duration-150 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>{isClearing ? "Clearing..." : "Clear Chat"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Header (<lg): Compact, prioritizes chat history */}
      <div className="flex flex-col gap-1.5 lg:hidden">
        {!isMobileKeyboardOpen && (
          <div className="flex items-center justify-between gap-2 min-w-0">
            <h1 className="text-[15px] leading-5 font-semibold text-[#0F172A] truncate">
              AI Contract Chat
            </h1>
            {selectedContractId && (
              <span className="text-[11px] font-medium text-[#64748B] truncate max-w-[45%]">
                {selectedContract?.status === "ready"
                  ? "Ready"
                  : selectedContract?.status ?? ""}
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5 min-w-0">
          <div className="flex-1 min-w-0">
            <ContractSelector
              contracts={contracts}
              selectedContractId={selectedContractId}
              loading={contractsLoading}
              disabled={isSending || isClearing}
              onSelect={onSelectContract}
            />
          </div>

          {selectedContractId && (
            <div className="relative shrink-0" ref={mobileMenuRef}>
              <button
                type="button"
                aria-label="Chat actions"
                aria-haspopup="menu"
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="inline-flex items-center justify-center w-8 h-8 rounded-[8px] border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <MoreVertical className="w-4 h-4" aria-hidden="true" />
              </button>

              {mobileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-44 rounded-[10px] bg-white border border-[#E2E8F0] shadow-md py-1 z-30"
                >
                  <Link
                    to={`/contracts/${selectedContractId}`}
                    role="menuitem"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-[13px] font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    <FileText
                      className="w-4 h-4 text-[#4F46E5]"
                      aria-hidden="true"
                    />
                    <span>Contract Details</span>
                  </Link>

                  {hasMessages && (
                    <button
                      type="button"
                      role="menuitem"
                      disabled={isSending || isClearing}
                      onClick={() => {
                        setMobileMenuOpen(false)
                        onClearChat()
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-[13px] font-medium text-[#BF0715] hover:bg-[#FFDAD6]/40 disabled:opacity-50 text-left cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span>{isClearing ? "Clearing..." : "Clear Chat"}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
