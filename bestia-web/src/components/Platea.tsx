import type { Fan } from "@/lib/fans";
import { hasLook } from "@/lib/avatar/catalog";
import { withSpecial } from "@/lib/avatar/special";
import { REACTION_MS, type Bubbles } from "./audience";
import { Character, CROPS } from "./Character";
import { Passing } from "./Passing";

/**
 * La platea sotto il tavolo visto dall'alto: una fila di poltrone rosse con chi guarda la partita da fuori,
 * e sopra ognuno la sua reazione. Senza nessuno non occupa spazio. Misure in em: va bene per TV e telefono.
 */
export function Platea({ fans, bubbles, max, paused = false, me }: { fans: readonly Fan[]; bubbles: Bubbles; max: number; /** Sopra c'è una scenetta: le reazioni aspettano. */ paused?: boolean; me?: string }) {
  if (fans.length === 0) return null;
  const shown = fans.length > max ? fans.slice(0, max - 1) : fans;
  const more = fans.length - shown.length;
  return (
    <section aria-label="Platea" className="shrink-0 rounded-[1em] bg-gradient-to-b from-night-800 to-night-900 px-[0.6em] pb-[0.4em] pt-[0.5em] ring-1 ring-white/5">
      <ul className="flex flex-wrap items-end justify-center gap-x-[0.5em] gap-y-[0.4em]">
        {shown.map((fan) => {
          const bubble = paused ? undefined : bubbles[fan.id];
          const character = withSpecial(fan.name, fan.character);
          return (
            <li key={fan.id} className="relative w-[3.6em]">
              {bubble && (
                <Passing
                  key={bubble.key}
                  ms={REACTION_MS}
                  onDone={bubble.done}
                  className="absolute inset-x-0 -top-[0.9em] z-10 mx-auto w-fit rounded-full bg-white px-[0.35em] text-[1.3em] leading-[1.5] shadow-lg"
                >
                  {bubble.text}
                </Passing>
              )}
              {/* lo schienale della poltrona, con chi ci sta seduto e il bracciolo davanti */}
              <span className="block rounded-t-[1em] bg-[#8c1c2b] px-[0.3em] pt-[0.3em] ring-1 ring-inset ring-white/10">
                <span className="relative block aspect-square overflow-hidden rounded-t-[0.8em] bg-[#6d1420]">
                  {hasLook(character) ? (
                    <Character config={character} crop={CROPS.bust} className="h-full w-full" />
                  ) : (
                    <span className="grid h-full place-items-center text-[1.4em] font-black text-white" aria-hidden>
                      {fan.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                </span>
              </span>
              <span className="block h-[0.35em] rounded-b-[0.3em] bg-[#a92a3b]" />
              <span className={`mt-[0.2em] block truncate text-center text-[max(10px,0.7em)] font-bold leading-tight ${fan.id === me ? "text-sky-200" : "text-white/80"}`}>{fan.id === me ? "Tu" : fan.name}</span>
            </li>
          );
        })}
        {more > 0 && <li className="self-center px-[0.4em] font-bold text-white/60">+{more}</li>}
      </ul>
    </section>
  );
}
