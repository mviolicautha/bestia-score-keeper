"use client";

import { Component, useEffect, useEffectEvent, useState, type ComponentType } from "react";
import { withTimeout } from "./tempo";
import type { Table3DProps } from "./types";

export type { Table3DHandle, Table3DProps } from "./types";
export { ZOOM } from "./types";

/**
 * Il tavolo 3D, scaricato solo quando si accende: chi non lo usa non scarica niente. Riempie il contenitore.
 * Se non si scarica o si rompe chiama `onFail`, e la pagina attorno resta in piedi; riaccendendolo si riprova da capo
 * (con next/dynamic no: un download fallito resterebbe fallito fino a ricaricare la pagina).
 */
export function Table3D(props: Table3DProps) {
  const [Scene, setScene] = useState<ComponentType<Table3DProps> | null>(null);
  const fail = useEffectEvent(() => props.onFail());
  useEffect(() => {
    let alive = true;
    withTimeout(import("./Table3D"))
      .then(({ default: Loaded }) => alive && setScene(() => Loaded))
      .catch((e) => {
        console.error(e);
        if (alive) fail();
      });
    return () => {
      alive = false;
    };
  }, []);
  if (!Scene) return <p className="grid h-full place-items-center text-white/60" role="status">Preparo il tavolo 3D…</p>;
  return (
    <Guard onFail={props.onFail}>
      <Scene {...props} />
    </Guard>
  );
}

class Guard extends Component<{ onFail: () => void; children: React.ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.broken ? null : this.props.children;
  }
}
