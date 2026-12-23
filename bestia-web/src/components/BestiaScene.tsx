import { getItem, hasLook, layersFor, type CharacterConfig } from "@/lib/avatar/catalog";
import type { SoundKind } from "@/lib/sounds";
import { CROPS, cropStyle, LayerImg } from "./Character";
import type { Scene } from "./bestia/kit";
import { BY_BACK, SCENES, WIN_BY_BACK, type SceneId } from "./bestia/scenes";

/**
 * La scenetta sulla TV, legata al "dietro" del personaggio: per chi va in bestia una presa in
 * giro (il drago lo carbonizza, la bara si chiude...), per chi vince una festa (il drago spara
 * fuochi d'artificio...). Chi ha un dietro senza scena dedicata, o nessun dietro, ha la scena
 * generica; chi non ha un personaggio resta con l'emoji (🐗 o 🏆). Le scene sono in ./bestia/.
 */

export type { SceneId };

/** "bestia" per chi paga, "vittoria" per chi vince. */
export type Mood = "bestia" | "vittoria";

/** Quanto dura il momento della bestia quando c'è una scena (senza, resta il cinghiale). */
export const SCENE_MS = 5200;
/** Le scene di vittoria finiscono entro questo tempo (si vince spesso: devono essere brevi). */
export const WIN_SCENE_MS = 3200;

export function sceneFor(config: CharacterConfig | null | undefined, mood: Mood = "bestia"): SceneId | null {
  if (!hasLook(config)) return null;
  const back = config.back ?? "";
  return mood === "vittoria" ? (WIN_BY_BACK[back] ?? "v_generica") : (BY_BACK[back] ?? "generica");
}

export const sceneSound = (id: SceneId): SoundKind => (SCENES[id] as Scene).sound;

const FADE: React.CSSProperties = {
  maskImage: "linear-gradient(to bottom, #000 72%, transparent 98%)",
  WebkitMaskImage: "linear-gradient(to bottom, #000 72%, transparent 98%)",
};

export function BestiaScene({ config, mood = "bestia", className = "" }: { config: CharacterConfig | null | undefined; mood?: Mood; className?: string }) {
  const id = sceneFor(config, mood);
  if (!id) return null;
  const scene: Scene = SCENES[id];
  const layers = layersFor(config);
  const back = layers.find((l) => l.key === config?.back);
  const body = layers.filter((l) => l !== back);
  // la faccia di un giocatore speciale si muove con la base
  const category = (key: string) => (key === "face" ? "base" : key === "base" || key === "eyebrows" ? key : getItem(key)?.category);
  const parts: { clip?: string; animation?: string; origin?: string; children?: React.ReactNode; style?: React.CSSProperties }[] = scene.bodyParts ?? [{ animation: scene.body }];
  const pieces = (front: boolean) =>
    back &&
    scene.pieces
      ?.filter((p) => !!p.front === front)
      .map((p, i) => <LayerImg key={`piece-${i}`} layer={back} style={{ clipPath: p.clip, animation: p.animation, transformOrigin: p.origin }} />);
  const mask = scene.backMask ? { maskImage: scene.backMask, WebkitMaskImage: scene.backMask, maskSize: "100% 100%", WebkitMaskSize: "100% 100%" } : undefined;

  return (
    <span className={`bestia-scene relative block aspect-square overflow-hidden ${className}`} aria-hidden data-scene={id}>
      <span style={{ ...cropStyle(CROPS.full), animation: scene.stage, ...(scene.fadeBottom ? FADE : undefined) }}>
        {scene.behind}
        {back && !scene.hideBack && <LayerImg layer={back} style={{ animation: scene.back, ...mask }} />}
        {pieces(false)}
        {scene.under}
        {parts.map((p, i) => (
          <span key={i} className="absolute inset-0" style={{ clipPath: p.clip, animation: p.animation, transformOrigin: p.origin, ...p.style }}>
            {body.map((l) => {
              const c = category(l.key);
              return <LayerImg key={l.key} layer={l} style={c ? scene.layer?.(c) : undefined} />;
            })}
            {p.children}
          </span>
        ))}
        {pieces(true)}
        {typeof scene.fx === "function" ? scene.fx({ body }) : scene.fx}
      </span>
      {scene.overlay}
    </span>
  );
}
