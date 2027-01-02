"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BarChart3, ChevronRight, Clapperboard, Gift, KeyRound, LogOut, Pencil, Trash2, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { AccountError, MIN_PASSWORD, passwordProblem, usernameProblem, type Account, type AccountService } from "@/lib/account";
import { restartApp, useAccount } from "@/lib/useAccount";
import { hasLook, isEmpty } from "@/lib/avatar/catalog";
import { withSpecial } from "@/lib/avatar/special";
import { getCharacter, saveCharacter } from "@/lib/avatar/store";
import { editorAccess, getCollections, refreshCollection, useCollection } from "@/lib/avatar/collection";
import { GIFTS } from "@/lib/gifts";
import { getGroups } from "@/lib/groups";
import { getHistory } from "@/lib/history";
import { formatCents } from "@/engine";
import { mute } from "@/lib/avvisi";
import { PushSwitch } from "@/components/Avvisi";
import { Button, Sheet } from "@/components/Sheet";
import { Character, CROPS } from "@/components/Character";
import { CharacterEditor } from "@/components/CharacterEditor";
import { ConfirmDialog, Toast, type ConfirmRequest, type ToastMessage } from "@/components/ui";
import { Disclaimer } from "@/components/Disclaimer";
import { useFestive } from "@/lib/season";
import { getReleases } from "@/lib/releases";
import { useWrappedOpen } from "@/lib/useWrapped";

const inputClass =
  "mt-1 w-full rounded-xl bg-night-900 px-4 py-3 outline-none ring-1 ring-white/10 focus:ring-gold-400 aria-[invalid=true]:ring-red-400";

const messageOf = (e: unknown) => (e instanceof AccountError || e instanceof Error ? e.message : "Qualcosa è andato storto.");

export default function AccountPage() {
  const { account, reload, accounts } = useAccount();

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <h1 className="mb-6 text-3xl font-black">Profilo</h1>

      {!accounts ? (
        <p className="text-white/60">Gli account funzionano solo con il backend online (Supabase). Ora le partite sono salvate su questo dispositivo.</p>
      ) : account === undefined ? (
        <p className="text-white/45">Caricamento…</p>
      ) : account === null ? (
        <div className="space-y-3">
          <p className="text-white/60">Non riesco a collegarmi. Controlla la connessione e riprova.</p>
          <Button variant="secondary" onClick={() => void reload()}>
            Riprova
          </Button>
        </div>
      ) : account.username ? (
        <Profile account={account} accounts={accounts} onChanged={reload} />
      ) : (
        <SignIn accounts={accounts} />
      )}

      <FestiveToggle />
      <Disclaimer className="mt-10" />
    </main>
  );
}

/** Nella settimana di Natale: si può spegnere il tema natalizio su questo dispositivo. */
function FestiveToggle() {
  const { inSeason, mode, setMode } = useFestive();
  if (!inSeason) return null;
  const on = mode !== "off";
  return (
    <section className="mt-10">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-white/40">Aspetto</h2>
      <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-night-800 p-4 ring-1 ring-white/5">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">❄ Tema natalizio</span>
          <span className="block text-xs text-white/45">Lucine e neve dal 21 al 27 dicembre, solo su questo dispositivo.</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={on}
          onChange={(e) => setMode(e.target.checked ? "auto" : "off")}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className="relative h-7 w-12 shrink-0 rounded-full bg-night-600 transition after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition peer-checked:bg-gold-400 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-gold-400"
        />
      </label>
    </section>
  );
}

/** Dove tornare dopo l'accesso (?next=/c/ABC234), solo percorsi interni all'app. */
function nextPath(): string | null {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
}

/** Ospite anonimo: entra con un account o ne crea uno. */
function SignIn({ accounts }: { accounts: AccountService }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);

  const registering = mode === "register";
  const userProblem = registering && touched ? usernameProblem(username) : null;
  const passProblem = registering && touched ? passwordProblem(password) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (registering && (usernameProblem(username) || passwordProblem(password))) return;
    setBusy(true);
    setError(null);
    try {
      if (registering) await accounts.register(username, password);
      else await accounts.login(username, password);
      restartApp(nextPath() ?? "/account");
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  function switchTo(next: "login" | "register") {
    setMode(next);
    setError(null);
    setTouched(false);
  }

  return (
    <>
      <div role="tablist" aria-label="Accesso" className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-night-800 p-1 ring-1 ring-white/5">
        {(["login", "register"] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => switchTo(m)}
            className={`rounded-xl py-2.5 text-sm font-bold transition ${mode === m ? "bg-night-600 text-white" : "text-white/50 hover:text-white/80"}`}
          >
            {m === "login" ? "Entra" : "Crea account"}
          </button>
        ))}
      </div>

      <form onSubmit={submit} noValidate>
        <label className="block text-sm text-white/60" htmlFor="username">
          Username
        </label>
        <input
          id="username"
          name="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={20}
          aria-invalid={!!userProblem}
          aria-describedby="username-hint"
          className={inputClass}
        />
        <p id="username-hint" className={`mt-1 text-xs ${userProblem ? "text-red-300" : "text-white/40"}`}>
          {userProblem ?? (registering ? "3–20 caratteri: lettere, numeri, punto e trattino basso." : " ")}
        </p>

        <label className="mt-3 block text-sm text-white/60" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={registering ? "new-password" : "current-password"}
          aria-invalid={!!passProblem}
          aria-describedby="password-hint"
          className={inputClass}
        />
        <p id="password-hint" className={`mt-1 text-xs ${passProblem ? "text-red-300" : "text-white/40"}`}>
          {passProblem ?? (registering ? `Almeno ${MIN_PASSWORD} caratteri. Fatti aiutare dal portachiavi del telefono a ricordarla.` : " ")}
        </p>

        {error && (
          <p role="alert" className="mt-3 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200 ring-1 ring-red-400/30">
            {error}
          </p>
        )}

        <Button type="submit" className="mt-5 w-full" disabled={busy}>
          {busy ? "Un attimo…" : registering ? "Crea account" : "Entra"}
        </Button>
      </form>

      <div className="mt-6 space-y-2 text-xs leading-relaxed text-white/40">
        {registering ? (
          <p>
            Niente email: bastano username e password. Le partite che hai già fatto da questo telefono restano tue. Se dimentichi la
            password, finché resti collegato qui la cambi dal profilo; altrimenti chiedi a chi gestisce l&apos;app.
          </p>
        ) : (
          <p>Entrando, le partite fatte su questo telefono senza account non saranno più tue: crea l&apos;account se vuoi tenerle.</p>
        )}
      </div>
    </>
  );
}

/** Utente registrato: nome, personaggio, password, uscita ed eliminazione. */
function Profile({ account, accounts, onChanged }: { account: Account; accounts: AccountService; onChanged: () => Promise<void> }) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [editingCharacter, setEditingCharacter] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const name = account.displayName || account.username || "";
  const router = useRouter();
  const collection = useCollection();
  const access = editorAccess(collection, true);
  const show = (text: string, kind: ToastMessage["kind"]) => setToast({ text, kind, id: Date.now() });

  function openCharacter() {
    // l'editor lavora sui personaggi del dispositivo: parte da quello del profilo
    if (account.character && !isEmpty(account.character)) saveCharacter(name, account.character);
    setEditingCharacter(true);
  }

  return (
    <>
      <section className="flex items-center gap-4 rounded-3xl bg-night-800 p-4 ring-1 ring-white/5">
        <button
          onClick={openCharacter}
          className="relative w-20 shrink-0 overflow-hidden rounded-2xl bg-gradient-to-b from-night-600 to-night-900 ring-1 ring-white/10"
          aria-label="Modifica il tuo personaggio"
        >
          {hasLook(withSpecial(name, account.character)) ? (
            <Character config={withSpecial(name, account.character)} crop={CROPS.bust} label={`Personaggio di ${name}`} />
          ) : (
            <span className="flex aspect-square items-center justify-center text-white/40">
              <UserRound size={36} />
            </span>
          )}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xl font-bold">{name}</p>
          <p className="truncate text-sm text-white/45">@{account.username}</p>
        </div>
      </section>

      <CareerStrip />

      <ul className="mt-5 divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
        <Row icon={<UserRound size={18} />} label="Personaggio" onClick={openCharacter} />
        <Row icon={<BarChart3 size={18} />} label="Statistiche Bestia" onClick={() => router.push("/statistiche")} />
        <Row icon={<BarChart3 size={18} />} label="Statistiche Mercante" onClick={() => router.push("/mercante/statistiche")} />
        <Row icon={<BarChart3 size={18} />} label="Statistiche Biliardo" onClick={() => router.push("/biliardo/statistiche")} />
      </ul>

      <GiftKeys ask={setConfirm} show={show} />
      <WrappedKey ask={setConfirm} show={show} />

      <h2 className="mb-2 mt-8 text-xs font-semibold uppercase tracking-widest text-white/40">Impostazioni</h2>
      <ul className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
        <Row icon={<Pencil size={18} />} label="Nome al tavolo" detail={name} onClick={() => setEditingName(true)} />
        <PushSwitch />
        <Row icon={<KeyRound size={18} />} label="Cambia password" onClick={() => setChangingPassword(true)} />
        <Row
          icon={<LogOut size={18} />}
          label="Esci"
          onClick={() =>
            setConfirm({
              title: "Uscire dall'account?",
              message: "Per rientrare su questo telefono ti serviranno username e password.",
              confirmLabel: "Esci",
              onConfirm: async () => {
                await mute().catch(() => undefined); // se no gli avvisi continuano ad arrivare qui
                await accounts.logout();
                restartApp("/account");
              },
            })
          }
        />
      </ul>

      <button
        onClick={() =>
          setConfirm({
            title: "Eliminare l'account?",
            message: (
              <>
                Spariscono username, password, nome e personaggio. Le partite che hai condotto da master restano a chi ci ha giocato.{" "}
                <strong className="text-white">Non si può annullare.</strong>
              </>
            ),
            confirmLabel: "Elimina account",
            danger: true,
            onConfirm: async () => {
              try {
                await mute().catch(() => undefined);
                await accounts.deleteAccount();
                restartApp("/");
              } catch (e) {
                show(messageOf(e), "error");
              }
            },
          })
        }
        className="mt-8 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold text-red-300/80 hover:bg-red-500/10"
      >
        <Trash2 size={16} /> Elimina account
      </button>

      {editingName && (
        <NameSheet
          initial={name}
          onClose={() => setEditingName(false)}
          onSave={async (v) => {
            await accounts.setDisplayName(v);
            await onChanged();
            const warnings = await renameInGroups(v);
            if (warnings.length === 0) show("Nome salvato", "success");
            return warnings;
          }}
        />
      )}
      {changingPassword && (
        <PasswordSheet
          onClose={() => setChangingPassword(false)}
          onSave={async (v) => {
            await accounts.changePassword(v);
            show("Password cambiata", "success");
          }}
        />
      )}
      {editingCharacter && (
        <CharacterEditor
          name={name}
          unlocked={access.unlocked}
          collect={access.collect}
          onClose={() => setEditingCharacter(false)}
          onSaved={() =>
            void accounts.setCharacter(getCharacter(name)).then(
              () => onChanged(),
              (e) => show(messageOf(e), "error"),
            )
          }
        />
      )}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      <Toast toast={toast} onDone={() => setToast(null)} />
    </>
  );
}

/**
 * I regali chiusi che tocca a me sbloccare (0020_regalo_natale.sql): li vede solo il custode.
 * Sbloccati, arrivano a tutti e i telefoni aperti mostrano subito il popup.
 */
function GiftKeys({ ask, show }: { ask: (r: ConfirmRequest) => void; show: (text: string, kind: ToastMessage["kind"]) => void }) {
  const [keys, setKeys] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    getCollections()
      ?.giftKeys()
      .then((k) => alive && setKeys(k))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const known = keys.filter((id) => GIFTS[id]);
  if (known.length === 0) return null;
  return (
    <ul className="mt-5 divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-gold-400/40">
      {known.map((id) => {
        const gift = GIFTS[id];
        return (
          <Row
            key={id}
            icon={<Gift size={18} className="text-gold-400" />}
            label="Regalo da sbloccare"
            detail={`${gift.emoji} ${gift.quantity}× ${gift.pack === "oro" ? "oro" : "classica"}`}
            onClick={() =>
              ask({
                title: "Sbloccare il regalo per tutti?",
                message: (
                  <>
                    «{gift.title}» arriva subito a tutti gli account: chi ha l&apos;app aperta vede il popup in questo momento.{" "}
                    <strong className="text-white">Non si può richiudere.</strong>
                  </>
                ),
                confirmLabel: "Sblocca",
                onConfirm: async () => {
                  try {
                    await getCollections()!.unlockGift(id);
                    setKeys((k) => k.filter((x) => x !== id));
                    void refreshCollection();
                  } catch (e) {
                    show(messageOf(e), "error");
                  }
                },
              })
            }
          />
        );
      })}
    </ul>
  );
}

/**
 * "Natale in Bestia" da pubblicare a mano (0021_natale_in_bestia.sql): lo vede solo il custode, e
 * solo finché non è uscito. Se non lo tocca, esce da solo il 26 dicembre alle 20.
 */
function WrappedKey({ ask, show }: { ask: (r: ConfirmRequest) => void; show: (text: string, kind: ToastMessage["kind"]) => void }) {
  const open = useWrappedOpen();
  const [mine, setMine] = useState(false);
  useEffect(() => {
    let alive = true;
    getReleases()
      ?.canPublish()
      .then((yes) => alive && setMine(yes))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!mine || open) return null;
  return (
    <ul className="mt-5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-gold-400/40">
      <Row
        icon={<Clapperboard size={18} className="text-gold-400" />}
        label="Pubblica Natale in Bestia"
        detail="o esce il 26 alle 20"
        onClick={() =>
          ask({
            title: "Pubblicare Natale in Bestia?",
            message: (
              <>
                Da questo momento tutte le compagnie possono guardarlo, e chi ha l&apos;app aperta lo vede comparire.{" "}
                <strong className="text-white">Non si può ritirare.</strong>
              </>
            ),
            confirmLabel: "Pubblica",
            onConfirm: async () => {
              try {
                await getReleases()!.publish();
                show("Natale in Bestia è uscito!", "success");
              } catch (e) {
                show(messageOf(e), "error");
              }
            },
          })
        }
      />
    </ul>
  );
}

/** Partite giocate, in attivo e saldo totale (dallo storico): un tocco porta all'elenco. */
function CareerStrip() {
  const [totals, setTotals] = useState<{ played: number; won: number; total: number } | null>(null);
  useEffect(() => {
    const history = getHistory();
    if (!history) return;
    let alive = true;
    history.myHistory().then(
      (list) => {
        if (!alive) return;
        const played = list.filter((g) => g.myBalanceCents !== null);
        setTotals({
          played: played.length,
          won: played.filter((g) => (g.myBalanceCents ?? 0) > 0).length,
          total: played.reduce((sum, g) => sum + (g.myBalanceCents ?? 0), 0),
        });
      },
      () => {},
    );
    return () => {
      alive = false;
    };
  }, []);
  if (!totals || totals.played === 0) return null;
  const tone = totals.total > 0 ? "text-gain" : totals.total < 0 ? "text-loss" : "";
  return (
    <Link
      href="/storico"
      className="mt-3 flex items-center gap-2 rounded-2xl bg-night-800 p-2 pr-3 ring-1 ring-white/5 hover:bg-night-700"
      aria-label={`Le tue partite di Bestia: ${totals.played} giocate, ${totals.won} in attivo, saldo ${formatCents(totals.total, { signed: true })}`}
    >
      <span className="grid flex-1 grid-cols-3 gap-2 text-center">
        <Stat label="Giocate" value={String(totals.played)} />
        <Stat label="In attivo" value={String(totals.won)} />
        <Stat label="Saldo" value={formatCents(totals.total, { signed: true })} tone={tone} />
      </span>
      <ChevronRight size={18} className="shrink-0 text-white/30" />
    </Link>
  );
}

function Stat({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <span className="rounded-xl bg-night-900/60 px-1 py-2">
      <span className={`tabular block text-lg font-black ${tone}`}>{value}</span>
      <span className="block text-[11px] uppercase tracking-wider text-white/45">{label}</span>
    </span>
  );
}

function Row({ icon, label, detail, onClick }: { icon: React.ReactNode; label: string; detail?: string; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-white/5">
        <span className="text-white/50">{icon}</span>
        <span className="flex-1 font-semibold">{label}</span>
        {detail && <span className="max-w-[45%] truncate text-sm text-white/45">{detail}</span>}
      </button>
    </li>
  );
}

/** Porta il nome del profilo in tutte le compagnie: è quello che si vede in partita. Restituisce gli avvisi. */
async function renameInGroups(name: string): Promise<string[]> {
  try {
    const { taken, failed } = (await getGroups()?.renameMe(name)) ?? { taken: [], failed: [] };
    return [
      ...taken.map((g) => `In «${g}» c'è già qualcuno che si chiama ${name}: lì resti con il nome di prima.`),
      ...failed.map((g) => `In «${g}» non sono riuscito a cambiarlo: riprova.`),
    ];
  } catch {
    return ["Non sono riuscito a cambiarlo nelle compagnie: riprova."];
  }
}

/** `onSave` restituisce gli avvisi da leggere con calma: se ce ne sono, il foglio resta aperto. */
function NameSheet({ initial, onClose, onSave }: { initial: string; onClose: () => void; onSave: (v: string) => Promise<string[]> }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open onClose={onClose} title="Nome al tavolo">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          setWarnings([]);
          try {
            const left = await onSave(value.trim());
            if (left.length === 0) return onClose();
            setWarnings(left);
          } catch (err) {
            setError(messageOf(err));
          }
          setBusy(false);
        }}
      >
        <label className="block text-sm text-white/60" htmlFor="display-name">
          Come ti chiamano gli altri
        </label>
        <input id="display-name" value={value} onChange={(e) => setValue(e.target.value)} maxLength={20} className={inputClass} />
        <p className="mt-1 text-xs text-white/50">Cambia in tutte le tue compagnie. Nelle partite già iniziate resta quello di prima.</p>
        {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
        {warnings.length > 0 && (
          <div role="alert" className="mt-4 space-y-1 rounded-xl bg-amber-500/15 p-3 text-sm text-amber-200">
            <p className="font-semibold">Nome salvato nel profilo, ma non ovunque.</p>
            {warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
          </div>
        )}
        <Button type="submit" className="mt-5 w-full" disabled={busy || !value.trim()}>
          {busy ? "Un attimo…" : "Salva"}
        </Button>
        {warnings.length > 0 && (
          <Button type="button" variant="ghost" className="mt-2 w-full" onClick={onClose}>
            Va bene così
          </Button>
        )}
      </form>
    </Sheet>
  );
}

function PasswordSheet({ onClose, onSave }: { onClose: () => void; onSave: (v: string) => Promise<void> }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open onClose={onClose} title="Cambia password">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const problem = passwordProblem(value);
          if (problem) return setError(problem);
          setBusy(true);
          try {
            await onSave(value);
            onClose();
          } catch (err) {
            setError(messageOf(err));
            setBusy(false);
          }
        }}
      >
        <label className="block text-sm text-white/60" htmlFor="new-password">
          Nuova password
        </label>
        <input
          id="new-password"
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete="new-password"
          className={inputClass}
        />
        <p className="mt-1 text-xs text-white/40">Non serve quella vecchia: questo telefono è già collegato al tuo account.</p>
        {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
        <Button type="submit" className="mt-5 w-full" disabled={busy}>
          Cambia password
        </Button>
      </form>
    </Sheet>
  );
}
