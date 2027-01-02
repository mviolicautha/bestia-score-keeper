"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MessageCircle, SendHorizontal } from "lucide-react";
import { Sheet } from "@/components/Sheet";
import { Avatar } from "@/components/ui";
import type { BiliardoState } from "./engine";
import { CHAT_MAX, type ChatMessage } from "./store";
import type { Chat } from "./useChat";

/** La chat della partita: il bottone, i messaggi che compaiono sul tavolo e il pannello per scrivere. */

export function ChatButton({ unread, onClick }: { unread: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={unread ? `Chat, ${unread} da leggere` : "Chat"} className="pointer-events-auto relative grid h-12 w-12 shrink-0 place-items-center rounded-full bg-night-950/75 ring-1 ring-white/10 outline-none transition active:scale-95 focus-visible:ring-4 focus-visible:ring-gold-400">
      <MessageCircle size={21} />
      {unread > 0 && <span aria-hidden className="tabular absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-gold-400 px-1 text-xs font-black text-night-950">{unread > 9 ? "9+" : unread}</span>}
    </button>
  );
}

/** I messaggi appena arrivati, sopra il tavolo. Toccandoli si apre la chat; sulla TV si leggono e basta. */
export function Bubbles({ list, onOpen }: { list: readonly ChatMessage[]; onOpen?: () => void }) {
  const look = "w-fit max-w-full animate-pop-in rounded-2xl bg-night-950/85 px-3 py-1.5 text-left text-[0.9em] leading-snug ring-1 ring-white/15 motion-reduce:animate-none";
  return list.map((m) => {
    const line = <span className={`break-words ${onOpen ? "line-clamp-2" : ""}`}><b className="text-gold-400">{m.name}</b> {m.text}</span>;
    return onOpen ? <button key={m.id} type="button" onClick={onOpen} className={`pointer-events-auto ${look}`}>{line}</button> : <p key={m.id} className={look}>{line}</p>;
  });
}

export function ChatPanel({ chat, s, open, onClose }: { chat: Chat; s: BiliardoState; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Chat della partita">
      <Talk chat={chat} s={s} />
    </Sheet>
  );
}

const clock = (at: string) => new Date(at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });

function Talk({ chat: { messages, markRead, say }, s }: { chat: Chat; s: BiliardoState }) {
  const [text, setText] = useState(""), [sending, setSending] = useState(false), [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null), last = messages?.at(-1)?.id;
  useEffect(markRead, [markRead]);
  useLayoutEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [last]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const said = text.trim().replace(/\s+/g, " ");
    if (!said || sending) return;
    setText("");
    setError(null);
    setSending(true);
    const problem = await say(said);
    setSending(false);
    if (!problem) return;
    setError(problem);
    // Non si perde quello che si era scritto, a meno che non se ne stia già scrivendo un altro.
    setText((now) => now || said);
  }
  return (
    <>
      {/* Basso: sopra si continua a vedere il tavolo. */}
      <ol ref={list} role="log" aria-label="Messaggi" tabIndex={0} className="max-h-[38dvh] space-y-2 overflow-y-auto overscroll-contain outline-none">
        {messages?.length === 0 && <li className="py-6 text-center text-white/55">Ancora nessun messaggio.</li>}
        {messages?.map((m) => (
          <li key={m.id} className={`flex items-end gap-2 ${m.mine ? "justify-end" : ""}`}>
            {!m.mine && <Avatar name={m.name} seat={Math.max(0, s.players.findIndex((p) => p.name === m.name))} size="sm" />}
            <div className={`min-w-0 max-w-[80%] rounded-2xl px-3 py-2 ${m.mine ? "bg-felt-700" : "bg-night-600"}`}>
              <p className="text-xs text-white/60">{!m.mine && <b className="text-gold-400">{m.name} · </b>}{clock(m.at)}</p>
              <p className="break-words leading-snug">{m.text}</p>
            </div>
          </li>
        ))}
      </ol>
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-red-300">{error}</p>}
      <form onSubmit={(e) => void send(e)} className="mt-3 flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={CHAT_MAX} aria-label="Messaggio" placeholder="Scrivi un messaggio" autoComplete="off" enterKeyHint="send" className="h-12 min-w-0 flex-1 rounded-2xl bg-night-700 px-4 text-base outline-none ring-1 ring-white/10 placeholder:text-white/40 focus:ring-2 focus:ring-gold-400" />
        <button type="submit" disabled={!text.trim() || sending} aria-label="Invia" className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gold-400 text-night-950 transition active:scale-95 disabled:opacity-40">
          <SendHorizontal size={20} />
        </button>
      </form>
    </>
  );
}
