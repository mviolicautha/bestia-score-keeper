"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Bot, Crosshair, QrCode, WifiOff, X } from "lucide-react";
import { CallGroup } from "@/components/Avvisi";
import { InviteSheet } from "@/components/InviteSheet";
import { BackLink } from "@/components/nav";
import { Button } from "@/components/Sheet";
import { Avatar } from "@/components/ui";
import { isEmpty } from "@/lib/avatar/catalog";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { characterKey, getCharacter } from "@/lib/avatar/store";
import { normalizeCode } from "@/lib/online";
import { unlock } from "@/lib/sounds";
import { tableNameOf, useAccount } from "@/lib/useAccount";
import { Gioco } from "@/sparatutto/Gioco";
import { TEAMS } from "@/sparatutto/mondo";
import { lineup } from "@/sparatutto/partita";
import { HoldPick, MapPick, ModePick, RulesForm } from "@/sparatutto/Regole";
import { canPlayOnline } from "@/sparatutto/rete/radio";
import type { Room, Session, View } from "@/sparatutto/rete/stanza";
import { leaveRoom, useStanza } from "@/sparatutto/rete/useStanza";

const NAME = "sparatutto:nome";

/** La stanza: ci si trova qui, ognuno dal suo telefono, e da qui si va in piazza. */
export default function ShooterRoom() {
  const code = normalizeCode(useParams<{ code: string }>().code ?? "");
  const { account } = useAccount();
  const mine = tableNameOf(account);
  const [typed, setTyped] = useState<string | null>(null);
  const [asking, setAsking] = useState("");
  // Chi non ha un account dice come si chiama, e la volta dopo se lo ritrova.
  useEffect(() => {
    void Promise.resolve().then(() => { try { setAsking(window.localStorage.getItem(NAME) ?? ""); } catch { /* lo si riscrive */ } });
  }, []);
  const name = account === undefined ? null : (mine ?? typed), face = account?.character;
  const who = useMemo(() => (name ? { name, character: face ?? getCharacter(name) } : null), [name, face]);
  const { session, view } = useStanza(code, canPlayOnline ? who : null);

  const room = view?.room, people = useMemo(() => room?.match?.players ?? (room ? lineup({ people: room.seats, size: room.rules.size, mode: room.rules.mode }) : []), [room]);
  const looks = useMemo(() => Object.fromEntries(people.flatMap((p) => (isEmpty(p.character) ? [] : [[characterKey(p.name), p.character!]]))), [people]);
  if (!canPlayOnline) return <Shell><p className="mt-6 text-white/60">Per giocare ognuno dal suo telefono serve il collegamento a Supabase (vedi SUPABASE.md).</p></Shell>;
  if (!name && account !== undefined)
    return (
      <Shell>
        <h1 className="mt-4 text-2xl font-black">Come ti chiami?</h1>
        <form className="mt-4 flex gap-2" onSubmit={(e) => {
          e.preventDefault();
          const n = asking.trim();
          if (!n) return;
          try { window.localStorage.setItem(NAME, n); } catch { /* lo si riscrive */ }
          setTyped(n);
        }}>
          <input aria-label="Il tuo nome" value={asking} maxLength={30} onChange={(e) => setAsking(e.target.value)} placeholder="Il tuo nome" autoComplete="off" className="w-full rounded-xl bg-night-900 px-4 py-3 outline-none ring-1 ring-white/10 focus:ring-gold-400" />
          <Button type="submit" disabled={!asking.trim()}>Entra</Button>
        </form>
      </Shell>
    );
  if (!session || !view || view.status === "cerco") return <Shell><p className="mt-8 text-white/60" role="status">Cerco la stanza {code}…</p></Shell>;
  if (view.status !== "dentro" || !view.room)
    return <Shell><p className="mt-8 font-bold">{view.status === "piena" ? "La stanza è piena: ci si sta in otto." : "Ti hanno tolto dalla stanza."}</p></Shell>;
  return (
    <CharacterOverrides value={looks}>
      {view.world ? <Gioco key={view.room.match!.n} net={session} world={view.world} exit="/sparatutto" onExit={() => leaveRoom(code)} onAgain={() => session.begin()} /> : <Lobby code={code} session={session} view={view} room={view.room} />}
    </CharacterOverrides>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]"><BackLink fallback="/sparatutto" />{children}</main>;
}

function Lobby({ code, session, view, room }: { code: string; session: Session; view: View; room: Room }) {
  const [inviting, setInviting] = useState(false);
  const { rules, seats, match } = room, field = lineup({ people: seats, size: rules.size, mode: rules.mode });
  const row = (p: (typeof field)[number], i: number) => {
    const seat = seats[i], you = seat?.id === session.id, here = !seat || view.here.includes(seat.id);
    return (
      <li key={p.name} className={`rounded-xl p-1.5 text-sm font-semibold ${you ? "bg-gold-400/15 ring-1 ring-gold-400/50" : p.filler ? "bg-night-900" : "bg-night-700"}`}>
        <div className={`flex items-center gap-2 ${here ? "" : "opacity-50"}`}>
          <Avatar name={p.name} seat={i} size="sm" />
          <span className={`min-w-0 flex-1 truncate ${p.filler ? "text-white/55" : ""}`}>{p.name}</span>
          {p.filler && <Bot size={16} className="mr-1.5 shrink-0 text-white/30" aria-label="Lo muove il computer" />}
          {!here && <WifiOff size={16} className="mr-1.5 shrink-0 text-white/60" aria-label="Non collegato" />}
          {seat && !you && view.lead && !match && <button type="button" onClick={() => session.kick(seat.id)} aria-label={`Togli ${p.name}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/50 hover:bg-white/10"><X size={15} /></button>}
        </div>
        {you && rules.mode === "squadre" && !match && <button type="button" onClick={() => session.setTeam(p.team === 0 ? 1 : 0)} className="mt-0.5 h-8 w-full rounded-lg text-left text-xs text-gold-400 underline decoration-dotted underline-offset-2">Passa alle {TEAMS[p.team === 0 ? 1 : 0].name}</button>}
      </li>
    );
  };
  const all = field.map((p, i) => ({ p, i })), alone = view.here.length < 2;
  return (
    <Shell>
      <div className="mt-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold-400">Stanza</p>
          <h1 className="font-mono text-3xl font-black tracking-[0.2em]" aria-label={`Codice ${code.split("").join(" ")}`}>{code}</h1>
        </div>
        <Button variant="secondary" className="flex items-center gap-2" onClick={() => setInviting(true)}><QrCode size={20} /> Invita</Button>
      </div>
      {!view.up && <p role="status" className="mt-3 rounded-xl bg-night-800 px-4 py-2 text-sm font-semibold text-white/80">Senza rete: mi ricollego…</p>}
      <p className="mt-2 text-sm text-white/60">{alone ? "Sei il primo: fai entrare gli altri con il codice o il QR. Se ti aspettavi qualcuno, controlla il codice." : "La stanza resta aperta anche se qualcuno esce, chi l'ha creata compreso."}</p>

      {match ? (
        <p role="status" className="mt-5 rounded-2xl bg-night-800 p-4 text-center font-bold ring-1 ring-gold-400/40">Partita in corso: sono già tutti in otto. Entri alla prossima.</p>
      ) : (
        <Button className="mt-4 flex w-full items-center justify-center gap-2 py-4 text-lg" onClick={() => { void unlock(); session.begin(); }}><Crosshair size={22} /> Via, in piazza!</Button>
      )}

      <HoldPick className="mt-4 hidden pointer-coarse:block" />
      {!match && <CallGroup code={code} className="mt-3" />}

      <section aria-label="Chi gioca" className="mt-5">
        {rules.mode === "squadre" ? (
          <div className="grid grid-cols-2 gap-2">
            {([0, 1] as const).map((t) => (
              <section key={t} aria-label={TEAMS[t].name} className="min-w-0 rounded-2xl bg-night-800 p-2 ring-1 ring-white/5">
                <h2 className="px-1 pb-1.5 text-sm font-black" style={{ color: TEAMS[t].color }}>{TEAMS[t].name}</h2>
                <ul className="space-y-1.5">{all.filter(({ p }) => p.team === t).map(({ p, i }) => row(p, i))}</ul>
              </section>
            ))}
          </div>
        ) : <ul className="grid grid-cols-2 gap-1.5 rounded-2xl bg-night-800 p-2 ring-1 ring-white/5">{field.map(row)}</ul>}
      </section>

      {!match && (
        <>
          <MapPick className="mt-5" map={rules.map} onPick={(r) => session.setRules(r)} />
          <ModePick className="mt-3" mode={rules.mode} onPick={(r) => session.setRules(r)} />
          <RulesForm rules={rules} field={field} people={seats.length} onChange={(r) => session.setRules(r)} />
        </>
      )}
      <Link href="/sparatutto" onClick={() => leaveRoom(code)} className="mt-7 block rounded-2xl bg-night-800 px-4 py-3.5 text-center font-bold ring-1 ring-white/10">Esci dalla stanza</Link>
      {inviting && <InviteSheet code={code} title="Sparatutto" path="/sparatutto/s/" heading="Fai entrare gli altri" intro="Inquadrate il QR con la fotocamera, o scrivete il codice nella pagina dello Sparatutto: ognuno gioca dal suo telefono." shareText={`Vieni in piazza! Sparatutto, stanza ${code}`} onClose={() => setInviting(false)} />}
    </Shell>
  );
}
