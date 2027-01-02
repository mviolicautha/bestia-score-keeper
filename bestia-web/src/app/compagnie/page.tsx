"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ChevronRight, Crown, Plus, Users } from "lucide-react";
import { getGroups, type GroupSummary } from "@/lib/groups";
import { useKept } from "@/lib/kept";
import { useAccount } from "@/lib/useAccount";
import { Button, Sheet } from "@/components/Sheet";
import { AccountRequired, inputClass, messageOf } from "@/components/groupUi";
import { CodeEntry } from "@/components/CodeEntry";
import { Loading } from "@/components/Loading";

/** Le mie compagnie: aprirne una, crearne una nuova o entrare con un codice. */
export default function GroupsPage() {
  const { account } = useAccount();
  const groups = getGroups();
  const router = useRouter();
  const [list, setList] = useKept<GroupSummary[] | null>("compagnie", null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const registered = !!account?.username;

  const load = useCallback(async () => {
    if (!groups) return;
    try {
      setList(await groups.listMine());
      setError(null);
    } catch (e) {
      setError(messageOf(e));
    }
  }, [groups, setList]);

  useEffect(() => {
    if (registered) void Promise.resolve().then(load);
  }, [registered, load]);

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <h1 className="mb-2 text-3xl font-black">Compagnie</h1>
      <p className="mb-6 text-sm text-white/50">Il gruppo di amici con cui giochi: membri, partite e storico in un posto solo.</p>

      {!groups ? (
        <p className="text-white/60">Le compagnie funzionano solo con il backend online.</p>
      ) : account === undefined ? (
        <Loading />
      ) : !registered ? (
        <AccountRequired next="/compagnie" />
      ) : (
        <>
          <Button className="flex w-full items-center justify-center gap-2" onClick={() => setCreating(true)}>
            <Plus size={20} /> Crea una compagnia
          </Button>
          <CodeEntry label="Entra con un codice invito" className="mt-3" />

          {error && <p className="mt-6 text-sm text-red-300">{error}</p>}
          {!list && !error && <Loading rows={3} className="mt-7" />}
          {list?.length === 0 && (
            <p className="mt-10 text-center text-white/45">
              Non sei ancora in nessuna compagnia.
              <br />
              Creane una o fatti dare il codice da un amico.
            </p>
          )}
          {list && list.length > 0 && (
            <ul className="mt-7 space-y-2">
              {list.map((g) => (
                <li key={g.id}>
                  <Link href={`/compagnie/${g.id}`} className="flex items-center gap-3 rounded-2xl bg-night-800 p-4 ring-1 ring-white/5 hover:bg-night-700">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-night-600 text-white/60">
                      <Users size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{g.name}</span>
                      <span className="flex items-center gap-1 text-xs text-white/45">
                        {g.memberCount} {g.memberCount === 1 ? "membro" : "membri"}
                        {g.myRole === "admin" && (
                          <>
                            {" · "}
                            <Crown size={12} className="text-gold-400" /> amministri tu
                          </>
                        )}
                      </span>
                    </span>
                    <ChevronRight size={18} className="text-white/30" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {creating && account?.username && (
        <CreateGroupSheet
          defaultMemberName={account.displayName || account.username}
          onClose={() => setCreating(false)}
          onCreated={(id) => router.push(`/compagnie/${id}`)}
        />
      )}
    </main>
  );
}

function CreateGroupSheet({ defaultMemberName, onClose, onCreated }: { defaultMemberName: string; onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState("");
  const [me, setMe] = useState(defaultMemberName);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open onClose={onClose} title="Nuova compagnia">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            onCreated(await getGroups()!.create(name, me));
          } catch (err) {
            setError(messageOf(err));
            setBusy(false);
          }
        }}
      >
        <label className="block text-sm text-white/60" htmlFor="group-name">
          Nome della compagnia
        </label>
        <input id="group-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Gli amici del venerdì" className={inputClass} />
        <label className="mt-4 block text-sm text-white/60" htmlFor="my-name">
          Il tuo nome nella compagnia
        </label>
        <input id="my-name" value={me} onChange={(e) => setMe(e.target.value)} maxLength={20} className={inputClass} />
        <p className="mt-1 text-xs text-white/40">È il nome che comparirà nelle partite. Gli altri entreranno con il codice invito.</p>
        {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
        <Button type="submit" className="mt-5 w-full" disabled={busy || !name.trim() || !me.trim()}>
          Crea
        </Button>
      </form>
    </Sheet>
  );
}
