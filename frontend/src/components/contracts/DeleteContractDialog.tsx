import { useEffect } from "react"
import { AlertTriangle, Loader2, X } from "lucide-react"

import type { ContractSummary } from "../../types/contract.types"

interface DeleteContractDialogProps {
  contract: ContractSummary | null
  isDeleting: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}

export function DeleteContractDialog({
  contract,
  isDeleting,
  error,
  onCancel,
  onConfirm,
}: DeleteContractDialogProps) {
  useEffect(() => {
    if (!contract) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isDeleting) {
        onCancel()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [contract, isDeleting, onCancel])

  if (!contract) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-contract-title"
      aria-describedby="delete-contract-description"
    >
      <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-[12px] shadow-xl p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[10px] bg-[#FFDAD6] text-[#BF0715] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="delete-contract-title"
                className="text-[18px] leading-6 font-semibold text-[#0F172A]"
              >
                Delete Contract
              </h2>
              <p className="text-[13px] text-[#475569]">
                This action cannot be undone.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            aria-label="Close dialog"
            className="p-1.5 rounded-[8px] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-50 transition-colors duration-150 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p
          id="delete-contract-description"
          className="text-[14px] leading-5 text-[#475569]"
        >
          Are you sure you want to delete{" "}
          <span className="font-semibold text-[#0F172A] break-all">
            {contract.fileName}
          </span>
          ? Its indexed chunks and stored PDF file will be permanently removed.
        </p>

        {error && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-[8px] bg-[#FFDAD6] text-[#410002] text-[13px] font-medium"
          >
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="px-4 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[#0F172A] text-[14px] font-medium hover:bg-[#F1F5F9] disabled:opacity-50 transition-colors duration-150 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[8px] bg-[#BF0715] text-white text-[14px] font-medium hover:opacity-95 disabled:opacity-60 transition-opacity duration-150 cursor-pointer"
          >
            {isDeleting && (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            )}
            <span>{isDeleting ? "Deleting..." : "Delete Contract"}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
