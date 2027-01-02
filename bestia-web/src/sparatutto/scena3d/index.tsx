"use client";

import { Component, useEffect, useEffectEvent, useState, type ComponentType } from "react";
import { withTimeout } from "@/components/tavolo3d/tempo";
import type { World } from "../mondo";
import type { Scene } from "./scena";

export interface Square3DProps {
  world: World;
  /** La piazza è pronta (o è stata spenta). */
  onScene: (scene: Scene | null) => void;
  /** Il 3D non parte su questo dispositivo. */
  onFail: () => void;
  onSlow: () => void;
}

const load = () => import("./Sparatutto3D");

/** La piazza in 3D, scaricata solo quando si gioca. */
export function Square3D(props: Square3DProps) {
  const [Loaded, setLoaded] = useState<ComponentType<Square3DProps & { preparing: React.ReactNode }> | null>(null);
  const fail = useEffectEvent(() => props.onFail());
  useEffect(() => {
    let alive = true;
    withTimeout(load())
      .then((m) => alive && setLoaded(() => m.default))
      .catch((e) => {
        console.error(e);
        if (alive) fail();
      });
    return () => {
      alive = false;
    };
  }, []);
  const preparing = (
    <p className="absolute inset-0 grid place-items-center bg-night-950 text-white/60" role="status">
      {props.world.setup.roam ? "Preparo il paese…" : "Preparo la piazza…"}
    </p>
  );
  if (!Loaded) return preparing;
  return (
    <Guard onFail={props.onFail}>
      <Loaded {...props} preparing={preparing} />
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
