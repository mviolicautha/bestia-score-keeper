"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AccountRequired, messageOf } from "@/components/groupUi";
import { BackLink } from "@/components/nav";
import { Wrapped } from "@/components/wrapped/Wrapped";
import { getGroups, type GroupDetail } from "@/lib/groups";
import type { GroupNight } from "@/lib/groupStats";
import { getStats } from "@/lib/statsData";
import { useAccount } from "@/lib/useAccount";
import { canPreviewWrapped, inWrappedSeason } from "@/lib/wrapped";
import { demoSeason } from "@/lib/wrappedDemo";
import { useWrappedOpen } from "@/lib/useWrapped";

/** "Natale in Bestia", il wrapped di una compagnia. `/natale/prova` lo mostra con una stagione finta. */
export default function WrappedPage() {
  const { id } = useParams<{ id: string }>();
  return id === "prova" ? <Demo /> : <Real id={id} />;
}

function Demo() {
  const router = useRouter();
  const demo = useMemo(() => demoSeason(), []);
  return <Wrapped group="La compagnia di prova" members={demo.members} nights={demo.nights} meId="m0" onClose={() => router.push("/")} empty={null} />;
}

function Real({ id }: { id: string }) {
  const router = useRouter();
  const { account } = useAccount();
  const registered = !!account?.username;
  const open = useWrappedOpen();
  const allowed = open || canPreviewWrapped(account?.username);
  const [data, setData] = useState<{ group: GroupDetail; nights: GroupNight[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const back = `/compagnie/${id}`;

  const load = useCallback(async () => {
    const groups = getGroups();
    const stats = getStats();
    if (!groups || !stats) return setError("Natale in Bestia funziona solo con il backend online.");
    try {
      const [group, games] = await Promise.all([groups.get(id), groups.listGames(id)]);
      if (!group) return setError("Questa compagnia non esiste o non ne fai parte.");
      setData({ group, nights: await stats.groupNights(games.filter((g) => g.status === "ended" && inWrappedSeason(g.updatedAt))) });
      setError(null);
    } catch (e) {
      setError(messageOf(e));
    }
  }, [id]);
  useEffect(() => {
    if (registered && allowed) void Promise.resolve().then(load);
  }, [registered, allowed, load]);

  const message = (text: React.ReactNode) => (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-12 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackLink fallback={back} />
      <h1 className="text-3xl font-black">Natale in Bestia</h1>
      <div className="mt-4 text-white/65">{text}</div>
    </main>
  );
  if (error) return message(error);
  if (account === undefined) return message("Caricamento…");
  if (!registered) return message(<AccountRequired next={`/natale/${id}`} text="Per vedere Natale in Bestia serve un account." />);
  if (!allowed) return message("Esce al cinema il 26 dicembre alle 20. Fino ad allora il cast è segreto.");
  if (!data) return message("Monto il film della stagione…");
  return (
    <Wrapped
      group={data.group.name}
      members={data.group.members}
      nights={data.nights}
      meId={data.group.me?.id ?? null}
      onClose={() => router.push(back)}
      empty={message("In questa stagione non ci sono serate terminate: niente film, per ora.")}
    />
  );
}
