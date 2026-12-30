"use client";

import { useState } from "react";
import { formatCents, parseEuroToCents } from "@/engine/money";
import { Button, Sheet } from "@/components/Sheet";
import { Card } from "./Card";
import { CARDS } from "./cards";
import { aliveCards, canSee, type MercanteState, type TradeTerms } from "./engine";
import { field, nameIn } from "./parts";

/** Le carte e la persona da cui parte una proposta. */
export interface TradeStart { to?: string; give?: number[]; take?: number[] }

/**
 * Uno scambio: carte contro carte, contro soldi o tutti e due. Dal telefono `from` è chi lo usa;
 * chi conduce sceglie entrambi e lo registra già fatto. Le carte coperte degli altri non si vedono: dal
 * telefono si chiedono solo quelle mostrate, chi conduce scrive il numero che gli hanno detto.
 */
export function TradeSheet({
  s,
  from,
  start = {},
  viewer = from ?? null,
  onSubmit,
  onClose,
}: {
  s: MercanteState;
  /** Chi propone; senza, si sceglie. */
  from?: string;
  /** Con cosa si comincia. */
  start?: TradeStart;
  /** Chi guarda lo schermo: vede le sue carte e quelle mostrate. */
  viewer?: string | null;
  /** null se è andata, altrimenti cosa non va. */
  onSubmit: (t: TradeTerms) => Promise<string | null>;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(start.to ?? null);
  const [give, setGive] = useState<number[]>(start.give ?? []);
  const [take, setTake] = useState<number[]>(start.take ?? []);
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
      {a && <Picker key={`dà-${a}`} title={me ? "Le carte che dai" : `${nameA} dà`} s={s} owner={a} viewer={viewer} byNumber={!me} picked={give} onChange={setGive} />}
      {a && to && <Picker key={`riceve-${to}`} title={`${nameB} dà`} s={s} owner={to} viewer={viewer} byNumber={!me} picked={take} onChange={setTake} />}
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

function Picker({
  title,
  s,
  owner,
  viewer,
  byNumber,
  picked,
  onChange,
}: {
  title: string;
  s: MercanteState;
  owner: string;
  viewer: string | null;
  /** Le carte coperte si aggiungono scrivendone il numero. */
  byNumber: boolean;
  picked: number[];
  onChange: (cards: number[]) => void;
}) {
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState<string | null>(null);
  const alive = aliveCards(s, owner);
  const visible = alive.filter((c) => canSee(s, c, viewer) || picked.includes(c));
  const hidden = alive.length - visible.length;
  const name = nameIn(s, owner);

  function add() {
    const card = Number(text);
    if (!alive.includes(card)) return setWrong(`${name} non ha la carta ${text}`);
    setWrong(null);
    setText("");
    if (!picked.includes(card)) onChange([...picked, card]);
  }

  return (
    <fieldset className="mt-5">
      <legend className="text-sm text-white/60">
        {title}
        {picked.length > 0 && <strong className="text-gold-400"> · {picked.length}</strong>}
      </legend>
      {alive.length === 0 && <p className="mt-1 text-sm text-white/40">Nessuna carta in gioco.</p>}
      {visible.length > 0 && (
        <div className="mt-2 grid grid-cols-5 gap-2">
          {visible.map((c) => {
            const on = picked.includes(c);
            return (
              <button key={c} type="button" aria-pressed={on} onClick={() => onChange(on ? picked.filter((x) => x !== c) : [...picked, c])} className={`rounded-md transition ${on ? "-translate-y-1 ring-4 ring-gold-400" : "opacity-75"}`}>
                <Card card={c} sizes="90px" />
              </button>
            );
          })}
        </div>
      )}
      {hidden > 0 && !byNumber && (
        <p className="mt-2 text-sm text-white/50">
          {hidden === 1 ? `${name} ne ha una coperta: per chiederla, fattela mostrare.` : `${name} ne ha ${hidden} coperte: per chiederne una, fattela mostrare.`}
        </p>
      )}
      {hidden > 0 && byNumber && (
        <form
          className="mt-2 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <span className="flex-1 text-sm text-white/50">{hidden === 1 ? "1 coperta" : `${hidden} coperte`}: scrivi il numero</span>
          <input
            aria-label={`Numero della carta coperta di ${name}`}
            inputMode="numeric"
            placeholder={`1-${CARDS.length}`}
            value={text}
            onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 2))}
            className={`${field.replace("mt-1 w-full", "w-20")} tabular py-2 text-center font-black`}
          />
          <Button type="submit" variant="secondary" className="px-3 py-2 text-sm" disabled={text === ""}>
            Aggiungi
          </Button>
        </form>
      )}
      {wrong && (
        <p role="alert" className="mt-1 text-sm font-semibold text-loss">
          {wrong}
        </p>
      )}
    </fieldset>
  );
}
