"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bot, Flag, Plus, X } from "lucide-react";
import { GameSwitch } from "@/components/GameSwitch";
import { Loading } from "@/components/Loading";
import { Button } from "@/components/Sheet";
import { Avatar } from "@/components/ui";
import { coatOf } from "@/kart/colori";
import { SKILLS, type Skill } from "@/kart/computer";
import { ENGINES, type Engine } from "@/kart/mondo";
import { ALL, ITEMS } from "@/kart/oggetti";
import { dropRace, lapKey, lineup, loadChoice, loadRace, loadTally, MAX, sameName, saveChoice, SIZES, type Choice, type Tally } from "@/kart/partita";
import { TRACK_IDS, TRACKS, type TrackId } from "@/kart/piste";
import { clockOf, planOf } from "@/kart/Schermo";
import { isEmpty, type CharacterConfig } from "@/lib/avatar/catalog";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { characterKey } from "@/lib/avatar/store";
import { getGroups, type GroupMember } from "@/lib/groups";
import { tableNameOf, useAccount } from "@/lib/useAccount";

const PLANS = Object.fromEntries(TRACK_IDS.map((id) => [id, planOf(TRACKS[id].track, TRACKS[id].track.twoWay ? 34 : 14)])) as Record<TrackId, ReturnType<typeof planOf>>;
const kmOf = (id: TrackId) => `${(TRACKS[id].track.LAP / 1000).toLocaleString("it", { maximumFractionDigits: 1 })} km`;
const pick = (on: boolean) => `rounded-xl py-2.5 text-sm font-bold transition disabled:opacity-30 ${on ? "bg-gold-400 text-night-950" : "bg-night-800 ring-1 ring-white/10 hover:bg-night-700"}`;
const TITLE = "mb-2 text-xs font-semibold uppercase tracking-widest text-white/40";

export default function KartHome() {
  const router = useRouter();
  const { account } = useAccount();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [tally, setTally] = useState<Tally | null>(null);
  /** La gara rimasta a metà, se la pagina si era chiusa. */
  const [halted, setHalted] = useState<string | null>(null);
  const [friends, setFriends] = useState<GroupMember[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Quello dell'ultima volta; il primo posto è di chi ha questo telefono.
  useEffect(() => {
    if (account === undefined) return;
    void Promise.resolve().then(() => {
      const last = loadChoice(), mine = tableNameOf(account), others = last.people.filter((p) => !sameName(p.name, mine));
      setChoice({ ...last, people: mine ? [{ name: mine, character: account?.character ?? null }, ...others].slice(0, MAX) : last.people.length ? last.people : [{ name: "Tu" }] });
      setTally(loadTally());
      const race = loadRace(last);
      setHalted(race && `${TRACKS[last.track].name}, giro ${race.me.lap} di ${last.laps}`);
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

  if (!choice) return <main className="mx-auto min-h-dvh max-w-lg px-4 pt-[max(1.5rem,env(safe-area-inset-top))]"><GameSwitch current="kart" page="partite" /><Loading className="mt-8" /></main>;
  const { people, size } = choice, field = lineup(choice), alone = size === 1, set = (o: Partial<Choice>) => setChoice({ ...choice, ...o });
  const looks = Object.fromEntries(field.flatMap((p) => (isEmpty(p.character) ? [] : [[characterKey(p.name), p.character!]])));
  const missing = friends.filter((m) => !people.some((p) => sameName(p.name, m.name))), full = people.length >= MAX;
  const add = (who: string, character?: CharacterConfig | null) => {
    const n = who.trim();
    if (!n) return;
    if (people.some((p) => sameName(p.name, n))) return setError(`${n} c'è già`);
    if (full) return setError(`Sulla griglia si sta al massimo in ${MAX}`);
    const next = [...people, { name: n, character: character ?? null }];
    set({ people: next, size: SIZES.find((s) => s > 1 && s >= Math.max(next.length, size)) ?? MAX });
    setName("");
    setError(null);
  };
  const options = <T extends string | number>(label: string, values: readonly T[], value: T, onPick: (v: T) => void, show: (v: T) => string = String, off: (v: T) => boolean = () => false) => (
    <fieldset className="mt-5">
      <legend className="mb-1.5 text-sm text-white/60">{label}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        {values.map((v) => <button key={v} type="button" aria-pressed={value === v} disabled={off(v)} onClick={() => onPick(v)} className={pick(value === v)}>{show(v)}</button>)}
      </div>
    </fieldset>
  );

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <GameSwitch current="kart" page="partite" className="mb-5" />
      <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold-400">Kartmucia</p>
      <h1 className="text-2xl font-black leading-tight">{TRACKS[choice.track].title}</h1>
      <p className="mt-1 text-sm text-white/60">Per le strade vere, con le vostre facce al volante. In verticale o in orizzontale.</p>
      <div role="radiogroup" aria-label="Su che pista" className="mt-4 grid grid-cols-2 gap-3">
        {TRACK_IDS.map((id) => { const { box, path, w, h } = PLANS[id], { laps } = TRACKS[id], k = Math.max(1, w / 436, h / 327); return (
          <button key={id} type="button" role="radio" aria-checked={choice.track === id} onClick={() => set({ track: id, laps: laps.some((n) => n === choice.laps) ? choice.laps : laps[1] })} className={`flex flex-col rounded-2xl bg-night-800 p-4 text-left transition last:odd:col-span-2 ${choice.track === id ? "ring-2 ring-gold-400" : "ring-1 ring-white/10 hover:bg-night-700"}`}>
            <svg aria-hidden viewBox={box} className="h-20 w-full"><path d={path} fill="none" stroke="#fff" strokeOpacity=".15" strokeWidth={26 * k} strokeLinejoin="round" /><path d={path} fill="none" stroke={choice.track === id ? "#ffc21a" : "#a9adb8"} strokeWidth={11 * k} strokeLinejoin="round" /></svg>
            <span className="mt-2 flex items-baseline justify-between gap-2 font-bold leading-tight">{TRACKS[id].name}<span className={`text-xs font-semibold ${choice.track === id ? "text-gold-400" : "text-white/50"}`}>{kmOf(id)}</span></span>
            <span className="mt-0.5 block text-xs text-white/55">{TRACKS[id].about}</span>
          </button>
        ); })}
      </div>

      {halted && <Button variant="secondary" className="mt-5 w-full" onClick={() => router.push("/kart/gioca")}>Riprendi la gara interrotta<span className="block text-xs font-semibold text-white/60">{halted}</span></Button>}
      <Button className="mt-5 flex w-full items-center justify-center gap-2 py-4 text-lg" disabled={!people.length} onClick={() => { dropRace(); saveChoice(choice); router.push("/kart/gioca"); }}>
        <Flag size={22} /> In pista!
      </Button>

      <CharacterOverrides value={looks}>
        <section aria-label="Chi corre" className="mt-6">
          <h2 className={TITLE}>Chi corre</h2>
          <ul className="grid grid-cols-2 gap-1.5 rounded-2xl bg-night-800 p-2 ring-1 ring-white/5">
            {field.map((p, i) => (
              <li key={p.name} className={`flex items-center gap-2 rounded-xl border-l-4 p-1.5 text-sm font-semibold ${i === 0 ? "bg-gold-400/15 ring-1 ring-gold-400/50" : p.filler ? "bg-night-900" : "bg-night-700"}`} style={{ borderColor: coatOf(i) }}>
                <Avatar name={p.name} seat={i} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate ${p.filler ? "text-white/55" : ""}`}>{p.name}</span>
                  {i === 0 ? <span className="block text-xs text-gold-400">Guidi tu</span> : !p.filler && <button type="button" aria-label={`Guida con ${p.name}`} onClick={() => set({ people: [...people.filter((x) => x.name === p.name), ...people.filter((x) => x.name !== p.name)] })} className="h-6 text-xs text-white/60 underline decoration-dotted underline-offset-2">Guida tu</button>}
                </span>
                {p.filler ? <Bot size={16} className="mr-1 shrink-0 text-white/30" aria-label="Uno del bar" /> : people.length > 1 && <button type="button" aria-label={`Togli ${p.name}`} onClick={() => set({ people: people.filter((x) => x.name !== p.name) })} className="grid h-9 w-8 shrink-0 place-items-center rounded-full text-white/50 hover:bg-white/10"><X size={15} /></button>}
              </li>
            ))}
          </ul>
        </section>
      </CharacterOverrides>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(name); }}>
        <input aria-label="Aggiungi un amico" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="Nome di un amico" autoComplete="off" className="w-full rounded-xl bg-night-900 px-4 py-3 outline-none ring-1 ring-white/10 focus:ring-gold-400" />
        <Button type="submit" variant="secondary" aria-label="Aggiungi" disabled={full}><Plus size={20} /></Button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-loss">{error}</p>}
      {missing.length > 0 && !full && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {missing.slice(0, 16).map((m) => <li key={m.id}><button type="button" onClick={() => add(m.name, m.character)} aria-label={`Aggiungi ${m.name}`} className="flex h-10 items-center gap-1.5 rounded-full border border-dashed border-white/25 px-3 text-sm font-bold text-white/75"><Plus size={15} /> {m.name}</button></li>)}
        </ul>
      )}
      <p className="mt-2 text-xs text-white/45">Gli altri kart li guida il computer.</p>

      {options("Quanti kart", SIZES, size, (n) => set({ size: n }), (n) => (n === 1 ? "A tempo" : String(n)), (n) => n > 1 && n < people.length)}
      {options("Cilindrata", Object.keys(ENGINES) as Engine[], choice.engine, (engine) => set({ engine }), (e) => ENGINES[e].label)}
      {options("Giri", TRACKS[choice.track].laps, choice.laps, (laps) => set({ laps }))}
      {!alone && <>{options("Quanto vanno forte gli altri", Object.keys(SKILLS) as Skill[], choice.skill, (skill) => set({ skill }), (s) => SKILLS[s].label)}<p className="mt-1 text-xs text-white/45">{SKILLS[choice.skill].about}.</p></>}

      <section aria-label="Cosa c'è nelle casse" className="mt-7">
        <h2 className={TITLE}>Cosa c&apos;è nelle casse</h2>
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {ALL.map((id) => <li key={id} className="flex items-center gap-3 rounded-xl bg-night-800 px-3 py-2 ring-1 ring-white/5"><span aria-hidden className="text-2xl">{ITEMS[id].icon}</span><span><b className="block text-sm">{ITEMS[id].label}</b><span className="block text-xs text-white/55">{ITEMS[id].about}</span></span></li>)}
        </ul>
      </section>

      {tally && (tally.races > 0 || Object.keys(tally.laps).length > 0) && (
        <section aria-label="I tuoi tempi" className="mt-7">
          <h2 className={TITLE}>I tuoi tempi, su questo dispositivo</h2>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {([...(tally.races ? [["Vinte", `${tally.wins}/${tally.races}`], ["Podi", tally.podiums]] : []), ...(Object.keys(ENGINES) as Engine[]).flatMap((e) => { const best = tally.laps[lapKey(choice.track, e)]; return best ? [[`${TRACKS[choice.track].name}, ${ENGINES[e].label}`, clockOf(best, 2)]] : []; })] as [string, string | number][]).map(([k, v]) => (
              <div key={k} className="flex flex-col-reverse rounded-2xl bg-night-800 py-3 ring-1 ring-white/5"><dt className="text-xs text-white/50">{k}</dt><dd className="tabular text-xl font-black">{v}</dd></div>
            ))}
          </dl>
        </section>
      )}
      <p className="mt-7 text-xs text-white/35">Pianta delle strade e delle case © <a className="underline" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>. Quote: <a className="underline" href="https://mapterhorn.com">Mapterhorn</a>. Prati e alberi ricavati da immagini Esri World Imagery.</p>
    </main>
  );
}
