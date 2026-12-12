import { CHAT, type ChatMessage } from "@card-32/protocol";
import { MessageCircle, SendHorizontal, Smile } from "lucide-react";
import { type FormEvent, lazy, Suspense, useEffect, useRef, useState } from "react";
import { nameColour } from "../../lib/seats";
import { showError } from "../../net/client";

const EmojiPicker = lazy(() => import("./EmojiPicker"));

interface ChatPanelProps {
  title: string;
  messages: readonly ChatMessage[];
  onSend: (text: string) => Promise<unknown>;
  emptyText: string;
  /** The viewer, so their own name can be shown as "You". */
  playerId?: string | undefined;
}

export function ChatPanel({ title, messages, onSend, emptyText, playerId }: ChatPanelProps) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll whenever a message arrives
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages.length]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      await onSend(trimmed);
      setText("");
      setPickerOpen(false);
    } catch (error) {
      showError(error);
    } finally {
      setSending(false);
    }
  };

  return (
    <section aria-label={title} className="flex h-full min-h-0 flex-col bg-panel">
      <h2 className="border-line border-b px-4 py-3 font-bold text-lg">{title}</h2>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 text-sm" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2.5 px-4 text-center text-muted">
            <MessageCircle className="size-7 text-pip" aria-hidden />
            <p className="max-w-[26ch]">{emptyText}</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {messages.map((message) => (
              <li key={message.id} className="break-words leading-snug">
                <span
                  className="font-semibold"
                  style={{ color: nameColour(message.from.playerId) }}
                >
                  {message.from.playerId === playerId ? "You" : message.from.nickname}
                </span>{" "}
                <span className="text-soft">{message.text}</span>
              </li>
            ))}
          </ul>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={submit}
        className="relative flex items-center gap-1 border-line border-t px-2 py-2"
      >
        <label htmlFor={`${title}-input`} className="sr-only">
          Message
        </label>
        <input
          id={`${title}-input`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={CHAT.maxLength}
          placeholder="Write a message"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm outline-none placeholder:text-pip"
        />
        <button
          type="button"
          onClick={() => setPickerOpen((open) => !open)}
          aria-label="Add emoji"
          aria-expanded={pickerOpen}
          className="rounded p-2 text-muted hover:text-fg"
        >
          <Smile className="size-4" />
        </button>
        <button
          type="submit"
          aria-label="Send message"
          disabled={!text.trim() || sending}
          className="rounded p-2 text-accent hover:text-fg disabled:text-pip"
        >
          <SendHorizontal className="size-4" />
        </button>
        {pickerOpen ? (
          <div className="absolute right-2 bottom-full z-20 mb-2">
            <Suspense fallback={<p className="rounded bg-ground p-3 text-xs">Loading emoji…</p>}>
              <EmojiPicker
                onPick={(emoji) => setText((t) => (t + emoji).slice(0, CHAT.maxLength))}
              />
            </Suspense>
          </div>
        ) : null}
      </form>
    </section>
  );
}
