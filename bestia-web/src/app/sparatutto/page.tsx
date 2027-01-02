"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bot, Crosshair, KeyRound, Plus, Smartphone, X } from "lucide-react";
import { GameSwitch } from "@/components/GameSwitch";
import { Loading } from "@/components/Loading";
import { Button, Sheet } from "@/components/Sheet";
import { Avatar } from "@/components/ui";
import { isEmpty, type CharacterConfig } from "@/lib/avatar/catalog";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { characterKey } from "@/lib/avatar/store";
import { getGroups, type GroupMember } from "@/lib/groups";
import { normalizeCode } from "@/lib/online";
import { GAME_CODE_LENGTH } from "@/lib/tvLink";
import { tableNameOf, useAccount } from "@/lib/useAccount";
import { TEAMS, type Team } from "@/sparatutto/mondo";
import { lineup, loadChoice, loadTally, MAX, sameName, saveChoice, SIZES, type Choice, type Person, type Tally } from "@/sparatutto/partita";
import { HoldPick, MapPick, ModePick, RulesForm, TownPick } from "@/sparatutto/Regole";
import { canPlayOnline } from "@/sparatutto/rete/radio";
import { newRoom } from "@/sparatutto/rete/useStanza";

export default function ShooterHome() {
  const router = useRouter();
  const { account } = useAccount();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [tally, setTally] = useState<Tally | null>(null);
  const [friends, setFriends] = useState<GroupMember[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  /** Il codice della stanza dove si vuole entrare, mentre lo si scrive. */
  const [code, setCode] = useState<string | null>(null);

  // Quello dell'ultima volta; il primo posto è di chi ha questo telefono.
  useEffect(() => {
    if (account === undefined) return;
    void Promise.resolve().then(() => {
      const last = loadChoice(), mine = tableNameOf(account), others = last.people.filter((p) => !sameName(p.name, mine));
      setChoice({ ...last, people: mine ? [{ ...last.people.find((p) => sameName(p.name, mine)), name: mine, character: account?.character ?? null }, ...others].slice(0, MAX) : last.people.length ? last.people : [{ name: "Tu" }] });
      setTally(loadTally());
    });
  }, [account]);

  const registered = !!account?.username;
  useEffect(() => {
    const service = getGroups();
    if (!service || !registered) return;
    let alive = true;
    void (async () => {
      try {
        const groups = await service.listMine(), all = (await Promise.all(groups.map((g) => service.get(g.id)))).flatMap((g) => g?.members ?? []);
        if (alive) setFriends(all.filter((m, i) => !m.isMe && all.findIndex((x) => sameName(x.name, m.name)) === i));
      } catch {
        /* senza rete i nomi si scrivono a mano */
      }
    })();
    return () => {
      alive = false;
    };
  }, [registered]);

  if (!choice) return <main className="mx-auto min-h-dvh max-w-lg px-4 pt-[max(1.5rem,env(safe-area-inset-top))]"><GameSwitch current="sparatutto" page="partite" /><Loading className="mt-8" /></main>;
  const { people, mode } = choice, field = lineup(choice), set = (o: Partial<Choice>) => setChoice({ ...choice, ...o });
  const looks = Object.fromEntries(field.flatMap((p) => (isEmpty(p.character) ? [] : [[characterKey(p.name), p.character!]])));
  const missing = friends.filter((m) => !people.some((p) => sameName(p.name, m.name))), full = people.length >= MAX;

  const add = (who: string, character?: CharacterConfig | null) => {
    const n = who.trim();
    if (!n) return;
    if (people.some((p) => sameName(p.name, n))) return setError(`${n} c'è già`);
    if (full) return setError(`In piazza si sta al massimo in ${MAX}`);
    const next: Person[] = [...people, { name: n, character: character ?? null }];
    set({ people: next, size: SIZES.find((s) => s >= Math.max(next.length, choice.size)) ?? MAX });
    setName("");
    setError(null);
  };
  /** Cambiando squadra si fissano anche gli altri, se no si rimescolano da soli. */
  const swap = (who: string) => set({ people: people.map((p) => {
    const team = field.find((f) => f.name === p.name)!.team;
    return { ...p, team: p.name === who ? ((team === 0 ? 1 : 0) as Team) : team };
  }) });
  const drop = (who: string) => set({ people: people.filter((p) => p.name !== who).map(({ name: n, character }) => ({ name: n, character })) });
  /** Prende il primo posto: è quello che si comanda. */
  const lead = (who: string) => set({ people: [...people.filter((p) => p.name === who), ...people.filter((p) => p.name !== who)] });

  const row = (p: (typeof field)[number]) => {
    const you = p.name === people[0]?.name;
    return (
      <li key={p.name} className={`rounded-xl p-1.5 text-sm font-semibold ${you ? "bg-gold-400/15 ring-1 ring-gold-400/50" : p.filler ? "bg-night-900" : "bg-night-700"}`}>
        <div className="flex items-center gap-2">
          <Avatar name={p.name} seat={field.indexOf(p)} size="sm" />
          <span className={`min-w-0 flex-1 truncate ${p.filler ? "text-white/55" : ""}`}>{p.name}</span>
          {p.filler && <Bot size={16} className="mr-1.5 shrink-0 text-white/30" aria-label="Uno del bar" />}
        </div>
        {/* I tasti stanno sotto: di fianco, in mezzo schermo di telefono, si mangiano il nome. */}
        {!p.filler && (
          <div className="mt-0.5 flex h-8 items-center whitespace-nowrap pl-1 text-xs">
            {you ? <span className="flex-1 text-gold-400">Lo comandi tu</span> : <button type="button" onClick={() => lead(p.name)} className="h-8 flex-1 text-left text-white/60 underline decoration-dotted underline-offset-2" aria-label={`Gioca con ${p.name}`}>Comanda tu</button>}
            {mode === "squadre" && <button type="button" onClick={() => swap(p.name)} aria-label={`Sposta ${p.name} nelle ${TEAMS[p.team === 0 ? 1 : 0].name}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-base text-white/60 hover:bg-white/10">⇄</button>}
            {people.length > 1 && <button type="button" onClick={() => drop(p.name)} aria-label={`Togli ${p.name}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/50 hover:bg-white/10"><X size={15} /></button>}
          </div>
        )}
      </li>
    );
  };

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <GameSwitch current="sparatutto" page="partite" className="mb-5" />
      <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold-400">Sparatutto</p>
      <h1 className="text-2xl font-black leading-tight">Sfida in piazza</h1>
      <p className="mt-1 text-sm text-white/60">In 3D, alle spalle del tuo personaggio. Da soli contro il computer, o con gli amici ognuno dal suo telefono.</p>

      <MapPick className="mt-5" map={choice.map} onPick={set} />
      <ModePick className="mt-3" mode={mode} onPick={set} />
      {/* Un computer non si gira. */}
      <HoldPick className="mt-4 hidden pointer-coarse:block" />

      <Button className="mt-4 flex w-full items-center justify-center gap-2 py-4 text-lg" disabled={!people.length} onClick={() => { saveChoice(choice); router.push("/sparatutto/gioca"); }}>
        <Crosshair size={22} /> In piazza!
      </Button>
      {canPlayOnline && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="secondary" className="flex items-center justify-center gap-2 text-sm" onClick={() => { const { map, goal, minutes, size, skill } = choice; router.push(`/sparatutto/s/${newRoom({ map, mode, goal, minutes, size, skill })}`); }}><Smartphone size={18} /> Ognuno dal suo</Button>
          <Button variant="secondary" className="flex items-center justify-center gap-2 text-sm" onClick={() => setCode("")}><KeyRound size={18} /> Ho un codice</Button>
        </div>
      )}
      <TownPick className="mt-5" onGo={() => { saveChoice(choice); router.push("/sparatutto/camucia"); }} />
      {code !== null && (
        <Sheet open onClose={() => setCode(null)} title="Entra in una stanza">
          <form onSubmit={(e) => { e.preventDefault(); if (normalizeCode(code).length === GAME_CODE_LENGTH) router.push(`/sparatutto/s/${normalizeCode(code)}`); }}>
            <input aria-label="Codice della stanza" autoFocus value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABC12" maxLength={9} autoCapitalize="characters" autoComplete="off" className="w-full rounded-xl bg-night-900 px-4 py-3 text-center font-mono text-xl uppercase tracking-[0.4em] outline-none ring-1 ring-white/10 focus:ring-gold-400" />
            <Button type="submit" className="mt-4 w-full" disabled={normalizeCode(code).length !== GAME_CODE_LENGTH}>Entra</Button>
          </form>
        </Sheet>
      )}

      <CharacterOverrides value={looks}>
        <section aria-label="Chi gioca" className="mt-6">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-white/40">Chi gioca</h2>
          {mode === "squadre" ? (
            <div className="grid grid-cols-2 gap-2">
              {([0, 1] as const).map((t) => (
                <section key={t} aria-label={TEAMS[t].name} className="min-w-0 rounded-2xl bg-night-800 p-2 ring-1 ring-white/5">
                  <h3 className="px-1 pb-1.5 text-sm font-black" style={{ color: TEAMS[t].color }}>{TEAMS[t].name}</h3>
                  <ul className="space-y-1.5">{field.filter((p) => p.team === t).map(row)}</ul>
                </section>
              ))}
            </div>
          ) : <ul className="grid grid-cols-2 gap-1.5 rounded-2xl bg-night-800 p-2 ring-1 ring-white/5">{field.map(row)}</ul>}
        </section>
      </CharacterOverrides>

      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(name); }}>
        <input aria-label="Aggiungi un amico" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="Nome di un amico" autoComplete="off" className="w-full rounded-xl bg-night-900 px-4 py-3 outline-none ring-1 ring-white/10 focus:ring-gold-400" />
        <Button type="submit" variant="secondary" aria-label="Aggiungi" disabled={full}><Plus size={20} /></Button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-loss">{error}</p>}
      {missing.length > 0 && !full && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {missing.slice(0, 16).map((m) => (
            <li key={m.id}><button type="button" onClick={() => add(m.name, m.character)} aria-label={`Aggiungi ${m.name}`} className="flex h-10 items-center gap-1.5 rounded-full border border-dashed border-white/25 px-3 text-sm font-bold text-white/75"><Plus size={15} /> {m.name}</button></li>
          ))}
        </ul>
      )}

      <RulesForm rules={choice} field={field} people={people.length} onChange={set} />

      {tally && tally.matches > 0 && (
        <section aria-label="I tuoi conti" className="mt-7">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-white/40">I tuoi conti, su questo dispositivo</h2>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {([["Vinte", `${tally.wins}/${tally.matches}`], ["Eliminati", tally.kills], ["Volte fuori", tally.deaths], ["In testa", tally.heads], ["Record", tally.most], ["Di fila", tally.streak]] as const).map(([k, v]) => (
              <div key={k} className="flex flex-col-reverse rounded-2xl bg-night-800 py-3 ring-1 ring-white/5"><dt className="text-xs text-white/50">{k}</dt><dd className="tabular text-xl font-black">{v}</dd></div>
            ))}
          </dl>
        </section>
      )}
      <p className="mt-7 text-center text-[11px] leading-snug text-white/35">Piante delle piazze e di Camucia: © <a href="https://www.openstreetmap.org/copyright" className="underline">OpenStreetMap contributors</a> (ODbL), Overture Maps. Quote del terreno: TINITALY 1.1, INGV (CC BY 4.0), Mapterhorn. Alberi e prati di Camucia ricavati dalle foto aeree Esri World Imagery.</p>
    </main>
  );
}
