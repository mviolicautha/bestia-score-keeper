"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getGroups, type GroupDetail } from "@/lib/groups";
import { useAccount } from "@/lib/useAccount";
import { GroupStatsSwitch } from "@/components/GameSwitch";
import { AccountRequired, messageOf } from "@/components/groupUi";
import { BackLink } from "@/components/nav";

/** La cornice delle statistiche di compagnia (Mercante, biliardo e generale): accesso, caricamento, errori. `load` deve restare la stessa funzione. */
export function GroupStatsShell<T>({ current, load, children }: { current: "mercante" | "biliardo" | "generale"; load: (group: GroupDetail) => Promise<T>; children: (data: T, group: GroupDetail) => React.ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const { account } = useAccount();
  const registered = !!account?.username;
  const [data, setData] = useState<{ group: GroupDetail; value: T } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!registered) return;
    let alive = true;
    (async () => {
      const groups = getGroups();
      if (!groups) throw new Error("Le statistiche funzionano solo con il backend online.");
      const group = await groups.get(id);
      if (!group) throw new Error("Questa compagnia non esiste o non ne fai parte.");
      const value = await load(group);
      if (alive) setData({ group, value });
    })().catch((e) => alive && setError(messageOf(e)));
    return () => {
      alive = false;
    };
  }, [registered, id, load]);

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-12 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackLink fallback={`/compagnie/${id}`} />
      <h1 className="text-3xl font-black">Statistiche</h1>
      {data && <p className="mt-1 text-sm text-white/50">{data.group.name}</p>}
      <GroupStatsSwitch groupId={id} current={current} />
      <div className="mt-6">
        {account !== undefined && !registered ? (
          <AccountRequired next={`/compagnie/${id}/statistiche/${current}`} text="Le statistiche della compagnia si vedono con un account." />
        ) : error ? (
          <p className="text-sm text-red-300">{error}</p>
        ) : !data ? (
          <p className="text-white/45">Rigioco le serate della compagnia…</p>
        ) : (
          children(data.value, data.group)
        )}
      </div>
    </main>
  );
}
