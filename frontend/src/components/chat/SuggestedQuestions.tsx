import { MessageSquarePlus } from "lucide-react"

const SUGGESTED_QUESTIONS = [
  "What is the termination notice period?",
  "Is liability capped for IP infringement?",
  "What are the payment terms and late fees?",
] as const

interface SuggestedQuestionsProps {
  disabled?: boolean
  onSelectQuestion: (question: string) => void
}

export function SuggestedQuestions({
  disabled = false,
  onSelectQuestion,
}: SuggestedQuestionsProps) {
  return (
    <div className="flex flex-col items-center gap-2.5 w-full max-w-xl">
      <span className="text-[12px] font-medium text-[#64748B]">
        Suggested questions
      </span>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {SUGGESTED_QUESTIONS.map((question) => (
          <button
            key={question}
            type="button"
            disabled={disabled}
            onClick={() => onSelectQuestion(question)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#C7D2FE] bg-[#EEF2FF] text-[13px] font-medium text-[#4F46E5] hover:bg-[#E0E7FF] hover:border-[#A5B4FC] disabled:opacity-50 transition-colors duration-150 cursor-pointer text-left"
          >
            <MessageSquarePlus
              className="w-3.5 h-3.5 text-[#4F46E5] shrink-0"
              aria-hidden="true"
            />
            <span>{question}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
