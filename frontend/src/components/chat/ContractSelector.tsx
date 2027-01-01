import type { ContractSummary } from "../../types/contract.types"

interface ContractSelectorProps {
  contracts: ContractSummary[]
  selectedContractId: string
  loading: boolean
  disabled?: boolean
  onSelect: (contractId: string) => void
}

export function ContractSelector({
  contracts,
  selectedContractId,
  loading,
  disabled = false,
  onSelect,
}: ContractSelectorProps) {
  if (loading && contracts.length === 0) {
    return (
      <div className="h-9 w-56 rounded-[8px] bg-[#E2E8F0] animate-pulse" />
    )
  }

  return (
    <select
      aria-label="Select contract for chat"
      value={selectedContractId}
      onChange={(e) => onSelect(e.target.value)}
      disabled={disabled || contracts.length === 0}
      className="w-full min-w-0 lg:w-auto lg:max-w-xs rounded-[8px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 lg:px-3 lg:py-2 text-[12px] lg:text-[13px] font-medium text-[#0F172A] focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/20 focus:outline-none disabled:opacity-60 cursor-pointer truncate"
    >
      {contracts.length === 0 ? (
        <option value="">No contracts available</option>
      ) : (
        contracts.map((contract) => (
          <option key={contract._id} value={contract._id}>
            {contract.fileName}
            {contract.status !== "ready" ? ` (${contract.status})` : ""}
          </option>
        ))
      )}
    </select>
  )
}
