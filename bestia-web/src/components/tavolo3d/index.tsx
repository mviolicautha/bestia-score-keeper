"use client";

import dynamic from "next/dynamic";
import type { Table3DProps } from "./types";

export type { Table3DHandle, Table3DProps } from "./types";

/** Il tavolo 3D, scaricato solo quando si accende: chi non lo usa non scarica niente. Riempie il contenitore. */
export const Table3D = dynamic<Table3DProps>(() => import("./Table3D"), {
  ssr: false,
  loading: () => <p className="grid h-full place-items-center text-white/60" role="status">Preparo il tavolo 3D…</p>,
});
