import { Link } from "react-router-dom"
import { FileText, Trash2 } from "lucide-react"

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
  onSelectContract,
  onClearChat,
}: ChatHeaderProps) {
  return (
    <header className="bg-white border border-[#E2E8F0] rounded-[12px] px-5 py-4 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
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
            <FileText className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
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
    </header>
  )
}
