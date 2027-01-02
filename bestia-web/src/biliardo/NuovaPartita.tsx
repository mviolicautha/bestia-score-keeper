"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeftRight, Plus, X } from "lucide-react";
import { Button } from "@/components/Sheet";
import { Avatar } from "@/components/ui";
import { isEmpty, type CharacterConfig } from "@/lib/avatar/catalog";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { characterKey, getCharacter } from "@/lib/avatar/store";
import { getGroups, type GroupDetail, type GroupSummary } from "@/lib/groups";
import { tableNameOf, useAccount } from "@/lib/useAccount";
import { other, replay, TARGETS, type Side, type StartedEvent } from "./engine";
import { versus } from "./incontro";
import { field } from "./parti";
import { getStore } from "./store";
import { rack } from "./table";

/** Gli avversari dell'ultima volta, per non riscriverli. */
const LAST_PLAYERS = "biliardo:giocatori";
function lastPlayers(): string[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(LAST_PLAYERS) ?? "[]");
    return Array.isArray(list) ? list.filter((n) => typeof n === "string").slice(0, 4) : [];
  } catch {
    return [];
  }
}
const MAX = 4;
const same = (a: string, b: string | null | undefined) => a.trim().toLowerCase() === b?.trim().toLowerCase();

/** La faccina di un giocatore; `look` è quella del profilo, quando si conosce. */
function Faced({ name, seat, look }: { name: string; seat: number; look?: CharacterConfig | null }) {
  return (
    <CharacterOverrides value={isEmpty(look) ? {} : { [characterKey(name)]: look! }}>
      <Avatar name={name} seat={seat} size="sm" />
    </CharacterOverrides>
  );
}

/** Chi gioca, in che squadra, a quante partite si arriva e con che mira. */
export function NewGame({ groups, initialGroup }: { groups: GroupSummary[]; initialGroup: string }) {
  const router = useRouter();
  const { account } = useAccount();
  const [title, setTitle] = useState("");
  /** Gli altri, più chi prepara se non ha un account (e quindi non sappiamo chi è). */
  const [others, setOthers] = useState<string[]>(lastPlayers);
  const [leftOut, setLeftOut] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [target, setTarget] = useState<number>(1);
  const [aid, setAid] = useState(true);
  /** Chi è stato spostato a mano nell'altra squadra (in quattro). */
  const [moved, setMoved] = useState<Record<string, Side>>({});

  const [groupId, setGroupId] = useState(initialGroup);
  const [detail, setDetail] = useState<GroupDetail | null>(null);
  useEffect(() => {
    if (!groupId) return;
    let alive = true;
    getGroups()?.get(groupId).then(
      (g) => alive && setDetail(g),
      () => alive && setError("Non riesco a leggere la compagnia: riprova"),
    );
    return () => {
      alive = false;
    };
  }, [groupId]);
  const group = detail?.id === groupId ? detail : null;
  // nella compagnia ognuno ha il nome che usa lì, che può non essere quello dell'account
  const myName = group?.me?.name ?? tableNameOf(account);
  const players = myName && !leftOut && !others.some((p) => same(p, myName)) && others.length < MAX ? [myName, ...others] : others;
  const memberOf = (n: string) => group?.members.find((m) => same(n, m.name));
  const lookOf = (n: string) => memberOf(n)?.character ?? (same(n, myName) ? account?.character : null);

  // Di partenza si alternano: primo e terzo contro secondo e quarto.
  const teams = players.reduce<[string[], string[]]>((t, p, i) => {
    t[moved[p] ?? ((i % 2) as Side)].push(p);
    return t;
  }, [[], []]);
  const fair = teams[0].length === teams[1].length && (players.length === 2 || players.length === 4);
  const defaultTitle = fair ? versus([teams[0].join(" e "), teams[1].join(" e ")]) : "I nomi di chi gioca";

  function add(who = name) {
    const n = who.trim();
    if (!n) return;
    if (players.some((p) => same(p, n))) return setError(`${n} c'è già`);
    if (players.length >= MAX) return setError("Al biliardo si gioca in due o in quattro");
    if (same(n, myName)) setLeftOut(false);
    else setOthers([...others, n]);
    if (who === name) setName("");
    setError(null);
  }
  function drop(p: string) {
    if (same(p, myName)) setLeftOut(true);
    setOthers(others.filter((x) => x !== p));
    setMoved({});
  }
  /** Scambia di squadra: in due ci si dà il cambio, in quattro con chi sta di fronte. */
  function swap(p: string) {
    const from: Side = teams[0].includes(p) ? 0 : 1, to = other(from), mate = teams[to][teams[from].indexOf(p)] ?? teams[to][0];
    const now = Object.fromEntries([...teams[0].map((n) => [n, 0]), ...teams[1].map((n) => [n, 1])]) as Record<string, Side>;
    setMoved({ ...now, [p]: to, ...(mate && { [mate]: from }) });
  }

  async function create() {
    setSaving(true);
    try {
      const ids = new Map(players.map((n, i) => [n, `p${i}`]));
      const event: StartedEvent = {
        type: "started", target, aid, rack: rack(), players: players.map((n) => ({ id: ids.get(n)!, name: n })),
        teams: [teams[0].map((n) => ids.get(n)!), teams[1].map((n) => ids.get(n)!)],
      };
      replay([event]); // squadre non valide: lancia prima di salvare
      const store = await getStore();
      // i personaggi creati qui viaggiano con la partita, così TV e telefoni li vedono subito
      if (store.online)
        event.characters = Object.fromEntries(event.players.flatMap((p) => {
          const look = memberOf(p.name)?.character ?? getCharacter(p.name);
          return look ? [[p.id, look]] : [];
        }));
      const members = Object.fromEntries(event.players.flatMap((p) => (memberOf(p.name) ? [[p.id, memberOf(p.name)!.id]] : [])));
      const game = await store.create(title.trim() || defaultTitle, event, group && { groupId: group.id, members });
      // chi prepara e gioca prende subito il suo posto (nella compagnia ci pensa già il database)
      const me = event.players.find((p) => same(p.name, myName));
      if (store.online && me && !members[me.id]) await store.claim(game.id, me.id, getCharacter(me.name)).catch(() => null);
      window.localStorage.setItem(LAST_PLAYERS, JSON.stringify(others.filter((p) => !same(p, myName))));
      router.push(`/biliardo/g/${game.code}`);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Salvataggio non riuscito");
      setSaving(false);
    }
  }

  const missing = group?.members.filter((m) => !m.isMe && !players.some((p) => same(p, m.name))) ?? [];
  return (
    <>
      <label className="block text-sm text-white/60" htmlFor="b-title">
        Nome della partita
      </label>
      <input id="b-title" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={defaultTitle} className={field} />

      {groups.length > 0 && (
        <>
          <label className="mt-5 block text-sm text-white/60" htmlFor="b-group">
            Compagnia
          </label>
          <select id="b-group" value={groupId} onChange={(e) => setGroupId(e.target.value)} className={field}>
            <option value="">Nessuna: partita al volo</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-white/40">{groupId ? "La vedranno tutti i membri. Chi ha un account trova il suo posto nell'app e, se ha gli avvisi accesi, riceve una notifica." : "La vede solo chi gioca o ha il codice."}</p>
        </>
      )}

      <form
        className="mt-5"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label className="block text-sm text-white/60" htmlFor="b-player">
          Giocatori: in due, o in quattro a coppie
        </label>
        <div className="mt-1 flex gap-2">
          <input id="b-player" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="Nome" autoComplete="off" className={field.replace("mt-1 ", "")} />
          <Button type="submit" variant="secondary" aria-label="Aggiungi giocatore">
            <Plus size={20} />
          </Button>
        </div>
      </form>
      {(missing.length > 0 || (myName && !players.some((p) => same(p, myName)))) && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {missing.map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => add(m.name)} aria-label={`Aggiungi ${m.name}`} className="flex h-10 items-center gap-1.5 rounded-full border border-dashed border-white/25 px-3 text-sm font-bold text-white/75">
                <Plus size={15} /> {m.name}
              </button>
            </li>
          ))}
          {myName && !players.some((p) => same(p, myName)) && (
            <li>
              <button type="button" onClick={() => add(myName)} className="flex h-10 items-center gap-1.5 rounded-full border border-dashed border-gold-400/60 px-3 text-sm font-bold text-gold-400">
                <Plus size={15} /> {myName} (tu)
              </button>
            </li>
          )}
        </ul>
      )}
      <div className="mt-3 grid grid-cols-2 gap-3">
        {([0, 1] as const).map((side) => (
          <section key={side} aria-label={side === 0 ? "Chi spacca" : "Avversari"} className="min-w-0 rounded-2xl bg-night-900 p-2 ring-1 ring-white/10">
            <h3 className="px-1 pb-1 text-xs font-semibold uppercase tracking-wider text-white/40">{side === 0 ? "Spacca" : "Contro"}</h3>
            <ul className="space-y-1.5">
              {teams[side].map((p) => (
                <li key={p} className="flex items-center gap-1 rounded-xl bg-night-600 p-1 text-sm font-semibold">
                  <Faced name={p} seat={players.indexOf(p)} look={lookOf(p)} />
                  <span className="ml-1 min-w-0 flex-1 truncate">{p}</span>
                  {players.length > 1 && (
                    <button type="button" onClick={() => swap(p)} aria-label={`Sposta ${p} dall'altra parte`} className="rounded-full p-1 text-white/50 hover:bg-white/10">
                      <ArrowLeftRight size={14} />
                    </button>
                  )}
                  <button type="button" onClick={() => drop(p)} aria-label={`Togli ${p}`} className="rounded-full p-1 text-white/50 hover:bg-white/10">
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <fieldset className="mt-5">
        <legend className="text-sm text-white/60">Vince chi arriva a</legend>
        <div className="mt-1 grid grid-cols-4 gap-2">
          {TARGETS.map((n) => (
            <button key={n} type="button" aria-pressed={target === n} onClick={() => setTarget(n)} className={`rounded-xl py-3 font-black transition ${target === n ? "bg-gold-400 text-night-950" : "bg-night-900 ring-1 ring-white/10"}`}>
              {n}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-white/45">{target === 1 ? "Una partita secca." : `Si gioca finché qualcuno vince ${target} partite.`}</p>
      </fieldset>

      <label className="mt-4 flex items-center gap-3 rounded-xl bg-night-900 p-3 ring-1 ring-white/10">
        <input type="checkbox" checked={aid} onChange={(e) => setAid(e.target.checked)} className="h-5 w-5 accent-gold-400" />
        <span className="text-sm">
          Aiuto alla mira
          <span className="block text-xs text-white/45">{aid ? "In 3D si vede quale bilia si colpisce e da che parte parte. Dall'alto no." : "Si mira a occhio: solo un pezzetto di linea, per tutti."}</span>
        </span>
      </label>

      {error && (
        <p role="alert" className="mt-4 text-sm font-semibold text-loss">
          {error}
        </p>
      )}
      <Button className="mt-6 w-full" disabled={!fair || saving || account === undefined || (!!groupId && !group)} onClick={() => void create()}>
        {fair ? "Metti le bilie" : players.length === 3 ? "Ne manca uno: in tre non si gioca" : "Servono due o quattro giocatori"}
      </Button>
    </>
  );
}
