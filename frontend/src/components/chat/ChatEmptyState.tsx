import { Sparkles } from "lucide-react"

import { SuggestedQuestions } from "./SuggestedQuestions"

interface ChatEmptyStateProps {
  contractName?: string
  disabled?: boolean
  onSelectQuestion: (question: string) => void
}

export function ChatEmptyState({
  contractName,
  disabled = false,
  onSelectQuestion,
}: ChatEmptyStateProps) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-4 py-10 gap-5">
      <div className="w-12 h-12 rounded-[12px] bg-[#E2DFFF]/70 text-[#4F46E5] flex items-center justify-center">
        <Sparkles className="w-6 h-6" aria-hidden="true" />
      </div>

      <div className="flex flex-col gap-1.5 max-w-md">
        <h2 className="text-[18px] leading-6 font-semibold text-[#0F172A]">
          Ask ContractIQ about this agreement
        </h2>
        <p className="text-[13px] leading-5 text-[#475569]">
          Answers are strictly grounded in{" "}
          <span className="font-medium text-[#0F172A]">
            {contractName || "your selected contract"}
          </span>{" "}
          using hybrid vector &amp; keyword retrieval with verified citations.
        </p>
      </div>

      <SuggestedQuestions
        disabled={disabled}
        onSelectQuestion={onSelectQuestion}
      />
    </div>
  )
}
