import type { KeyboardEvent } from "react"
import { Loader2, Send } from "lucide-react"

interface ChatInputProps {
  value: string
  disabled: boolean
  isSending: boolean
  placeholder?: string
  onChange: (value: string) => void
  onSubmit: () => void
}

const MAX_QUESTION_LENGTH = 2000

export function ChatInput({
  value,
  disabled,
  isSending,
  placeholder = "Ask a question about this contract...",
  onChange,
  onSubmit,
}: ChatInputProps) {
  const trimmed = value.trim()
  const canSend = !disabled && !isSending && trimmed.length > 0

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()
      if (canSend) {
        onSubmit()
      }
    }
  }

  return (
    <div className="border-t border-[#E2E8F0] bg-white px-4 sm:px-6 py-3.5 rounded-b-[12px]">
      <div className="flex items-end gap-2.5">
        <textarea
          rows={2}
          value={value}
          maxLength={MAX_QUESTION_LENGTH}
          disabled={disabled || isSending}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label="Contract question"
          className="flex-1 resize-none rounded-[10px] border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-[14px] leading-5 text-[#0F172A] placeholder:text-[#64748B] focus:border-[#4F46E5] focus:bg-white focus:ring-2 focus:ring-[#4F46E5]/20 focus:outline-none disabled:opacity-60"
        />

        <button
          type="button"
          disabled={!canSend}
          onClick={onSubmit}
          aria-label="Send question"
          className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-[10px] bg-[#4F46E5] text-white text-[14px] font-medium shadow-sm hover:opacity-95 disabled:opacity-50 disabled:pointer-events-none transition-opacity duration-150 cursor-pointer shrink-0"
        >
          {isSending ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="w-4 h-4" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">Send</span>
        </button>
      </div>

      <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#64748B]">
        <span>Press Enter to send, Shift + Enter for a new line</span>
        <span className="tabular-nums">
          {value.length}/{MAX_QUESTION_LENGTH}
        </span>
      </div>
    </div>
  )
}
