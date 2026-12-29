"use client";

import { useState } from "react";
import { formatCents, parseEuroToCents } from "@/engine/money";
import { Button, Sheet } from "@/components/Sheet";
import { Card } from "./Card";
import { aliveCards, type MercanteState, type TradeTerms } from "./engine";
import { field, nameIn } from "./parts";

/**
 * Uno scambio: carte contro carte, contro soldi o tutti e due. Dal telefono `from` è chi lo usa;
 * chi conduce sceglie entrambi e lo registra già fatto.
 */
export function TradeSheet({
  s,
  from,
  onSubmit,
  onClose,
}: {
  s: MercanteState;
  /** Chi propone; senza, si sceglie. */
  from?: string;
  /** null se è andata, altrimenti cosa non va. */
  onSubmit: (t: TradeTerms) => Promise<string | null>;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [give, setGive] = useState<number[]>([]);
  const [take, setTake] = useState<number[]>([]);
  const [money, setMoney] = useState("");
  const [asks, setAsks] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const a = from ?? chosen;
  const cents = money.trim() === "" ? 0 : parseEuroToCents(money);
  const me = from !== undefined;
  const nameA = nameIn(s, a);
  const nameB = nameIn(s, to);

  async function send() {
    if (!a || !to) return setError("Scegli con chi scambiare");
    if (cents === null) return setError("Scrivi i soldi così: 2 oppure 1,50");
    setSending(true);
    const problem = await onSubmit({ playerId: a, to, give, take, cents: asks ? -cents : cents });
    setSending(false);
    if (problem) setError(problem);
    else onClose();
  }

  const pick = (label: string, value: string | null, not: string | null, set: (id: string) => void) => (
    <div role="radiogroup" aria-label={label} className="mt-1 flex flex-wrap gap-2">
      {s.players
        .filter((p) => p.id !== not)
        .map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={value === p.id}
            onClick={() => set(p.id)}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${value === p.id ? "bg-gold-400 text-night-950 ring-gold-400" : "bg-night-900 ring-white/10"}`}
          >
            {p.name}
          </button>
        ))}
    </div>
  );

  return (
    <Sheet open onClose={onClose} title={me ? "Proponi uno scambio" : "Registra uno scambio"}>
      {!me && (
        <>
          <p className="text-sm text-white/60">Chi dà</p>
          {pick("Chi dà", chosen, to, (id) => {
            setChosen(id);
            setGive([]);
          })}
          <div className="h-4" />
        </>
      )}
      <p className="text-sm text-white/60">Con chi</p>
      {pick("Con chi", to, a, (id) => {
        setTo(id);
        setTake([]);
      })}
      {a && <Picker title={me ? "Le carte che dai" : `${nameA} dà`} cards={aliveCards(s, a)} picked={give} onChange={setGive} />}
      {a && to && <Picker title={`${nameB} dà`} cards={aliveCards(s, to)} picked={take} onChange={setTake} />}
      {a && to && (
        <>
          <p className="mt-5 text-sm text-white/60">Soldi (facoltativo)</p>
          <div className="mt-1 flex gap-2">
            <div role="radiogroup" aria-label="Chi mette i soldi" className="grid flex-1 grid-cols-2 gap-1 rounded-xl bg-night-900 p-1 text-sm font-bold ring-1 ring-white/10">
              {[false, true].map((v) => (
                <button key={String(v)} type="button" role="radio" aria-checked={asks === v} onClick={() => setAsks(v)} className={`truncate rounded-lg px-2 py-2 ${asks === v ? "bg-night-600" : "text-white/50"}`}>
                  {v ? `${nameB} paga` : me ? "Paghi tu" : `${nameA} paga`}
                </button>
              ))}
            </div>
            <input aria-label="Soldi (€)" inputMode="decimal" placeholder="0" value={money} onChange={(e) => setMoney(e.target.value)} className={`${field.replace("mt-1 w-full", "w-24")} tabular text-center font-black text-gold-400`} />
          </div>
          <p className="mt-1 text-xs text-white/40">Passano tra voi due, non dal piatto{cents ? `: ${formatCents(cents)}` : ""}.</p>
        </>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm font-semibold text-loss">
          {error}
        </p>
      )}
      <Button className="mt-5 w-full" disabled={!a || !to || sending || give.length + take.length === 0} onClick={() => void send()}>
        {me ? "Manda la proposta" : "Fatto: registra"}
      </Button>
    </Sheet>
  );
}

function Picker({ title, cards, picked, onChange }: { title: string; cards: number[]; picked: number[]; onChange: (cards: number[]) => void }) {
  return (
    <fieldset className="mt-5">
      <legend className="text-sm text-white/60">
        {title}
        {picked.length > 0 && <strong className="text-gold-400"> · {picked.length}</strong>}
      </legend>
      {cards.length === 0 && <p className="mt-1 text-sm text-white/40">Nessuna carta in gioco.</p>}
      <div className="mt-2 grid grid-cols-5 gap-2">
        {cards.map((c) => {
          const on = picked.includes(c);
          return (
            <button key={c} type="button" aria-pressed={on} onClick={() => onChange(on ? picked.filter((x) => x !== c) : [...picked, c])} className={`rounded-md transition ${on ? "-translate-y-1 ring-4 ring-gold-400" : "opacity-75"}`}>
              <Card card={c} sizes="90px" />
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
