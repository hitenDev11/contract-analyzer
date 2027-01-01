import { useEffect, useRef } from "react"

import { ChatMessage } from "./ChatMessage"
import { ChatLoading } from "./ChatLoading"
import type { UiChatMessage } from "../../types/chat.types"

interface ChatMessageListProps {
  contractId: string
  messages: UiChatMessage[]
  isSending: boolean
}

export function ChatMessageList({
  contractId,
  messages,
  isSending,
}: ChatMessageListProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const shouldAutoScrollRef = useRef(true)
  const prevCountRef = useRef(messages.length)

  const handleScroll = () => {
    const el = containerRef.current
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    shouldAutoScrollRef.current = distanceFromBottom < 120
  }

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const latestMessage = messages[messages.length - 1]
    const countIncreased = messages.length > prevCountRef.current
    prevCountRef.current = messages.length

    // Always scroll if the user just sent a message, otherwise only if near bottom
    if (
      (countIncreased && latestMessage?.role === "user") ||
      shouldAutoScrollRef.current
    ) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" })
    }
  }, [messages, isSending])

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className="flex-1 overflow-y-auto px-3 sm:px-6 pt-3 pb-4 sm:py-5 flex flex-col gap-3 sm:gap-5"
    >
      {messages.map((msg) => (
        <ChatMessage key={msg.id} contractId={contractId} message={msg} />
      ))}
      {isSending && <ChatLoading />}
    </div>
  )
}
