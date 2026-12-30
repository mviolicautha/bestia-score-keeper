// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { route } from "@/test/setup-next";
import { CARDS } from "@/mercante/cards";
import { SPLITS, callsAhead, deal, lotCards, replay, type MercanteEvent, type Secret } from "@/mercante/engine";
import { LocalStore } from "@/mercante/localStore";
import { setStoreForTests, type GameInfo } from "@/mercante/store";
import MercanteHome from "./page";
import MercanteGamePage from "./[id]/page";
import MercantePlayerPage from "./g/[code]/page";
import MercanteTvPage from "./tv/[code]/page";

vi.mock("next/navigation", async () => (await import("@/test/setup-next")).navigationMock);
vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));
vi.mock("next/image", async () => ({ default: (await import("@/test/setup-next")).ImageMock }));

interface Saved extends GameInfo {
  events: MercanteEvent[];
  secret: Secret;
}
const saved = (): Saved => JSON.parse(window.localStorage.getItem("mercante:games") ?? "[]")[0];
const state = () => replay(saved().events);
const user = userEvent.setup();
const nameOf = (card: number) => CARDS[card - 1].name;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  route.pushed = [];
  setStoreForTests(new LocalStore());
});
afterEach(() => {
  cleanup();
  setStoreForTests(null);
});

const players = ["Anna", "Bruno", "Carla"].map((name, i) => ({ id: `p${i}`, name }));

/** Una partita a tre già salvata, con tre carte a testa e 5 € di ingresso. */
async function newGame(fool?: boolean) {
  const { event, secret } = deal({ players, entryCents: 500, handSize: 3, split: [...SPLITS.equilibrato.split], foolRefund: false, fool });
  const store = new LocalStore();
  setStoreForTests(store);
  const game = await store.create("Natale", event, secret);
  route.id = game.id;
  route.code = game.code;
  return { store, game };
}

/** Tutti i lotti venduti ad Anna per 1 €. */
async function sellAll(store: LocalStore, id: string) {
  while (state().phase === "asta") {
    const { events, secret } = saved();
    await store.append(id, [{ type: "sold", playerId: "p0", cents: 100, cards: lotCards(events, secret) }], events.length, false);
  }
}

/** Banco, telefono e TV nella stessa pagina, ognuno nel suo riquadro. */
async function openAll() {
  render(
    <>
      <div data-testid="banco">
        <MercanteGamePage />
      </div>
      <div data-testid="telefono">
        <MercantePlayerPage />
      </div>
      <div data-testid="tv">
        <MercanteTvPage />
      </div>
    </>,
  );
  await within(screen.getByTestId("telefono")).findByText(/Tocca il tuo nome/);
  await within(screen.getByTestId("banco")).findByRole("region", { name: /Asta|Premi in palio/ });
  await within(screen.getByTestId("tv")).findByTestId("piatto");
  const [desk, phone, tv] = ["banco", "telefono", "tv"].map((id) => within(screen.getByTestId(id)));
  return { desk, phone, tv };
}

describe("Mercante in Fiera", () => {
  it("crea una partita con ingresso, carte iniziali e divisione scelti", async () => {
    render(<MercanteHome />);
    await user.click(screen.getByRole("button", { name: /Nuova partita/ }));
    for (const n of ["Anna", "Bruno", "Carla"]) await user.type(screen.getByLabelText(/^Giocatori/), `${n}{Enter}`);
    await user.clear(screen.getByLabelText(/Ingresso a testa/));
    await user.type(screen.getByLabelText(/Ingresso a testa/), "2,50");
    await user.click(screen.getByRole("button", { name: "Meno carte iniziali" }));
    await user.click(screen.getByRole("radio", { name: "Aggressivo" }));
    const fool = screen.getByRole("checkbox", { name: /Premio del tonto/ });
    expect(fool).toBeChecked();
    await user.click(fool);
    const [first, second, third] = [1, 2, 3].map((n) => screen.getByLabelText<HTMLInputElement>(`Rilancio ${n} (€)`));
    expect([first, second, third].map((x) => x.value)).toEqual(["0,50", "1", "2"]);
    await user.clear(second);
    await user.clear(third);
    await user.type(third, "0,20");
    expect(screen.getByText(/7,50.*nel piatto e 34 carte/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Dai le carte" }));

    await waitFor(() => expect(route.pushed).toEqual([`/mercante/${saved().id}`]));
    expect(saved().events[0]).toMatchObject({ entryCents: 250, handSize: 2, split: [60, 25, 10, 5], foolRefund: false, fool: false, raises: [20, 50] });
  });

  it("all'asta non dice quante carte ha il lotto: si scopre dopo averlo venduto", async () => {
    await newGame();
    render(<MercanteGamePage />);
    const auction = await screen.findByRole("region", { name: "Asta" });
    const lot = lotCards(saved().events, saved().secret);
    expect(auction).toHaveTextContent("Da 1 a 3 carte");
    expect(within(auction).queryAllByRole("img")).toHaveLength(0);

    await user.click(screen.getByRole("radio", { name: /Bruno/ }));
    await user.type(screen.getByLabelText(/Per quanto/), "4");
    await user.click(screen.getByRole("button", { name: /Aggiudicato a Bruno per 4,00/ }));

    const dialog = await screen.findByRole("dialog", { name: "Aggiudicato a Bruno!" });
    // si sa quante sono, non quali: quelle le vede solo Bruno, che qui non ha un telefono
    expect(dialog).toHaveTextContent(lot.length === 1 ? "1 carta per" : `${lot.length} carte per`);
    expect(within(dialog).queryAllByRole("img")).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Sono Bruno: fammele vedere" }));
    expect(within(dialog).getAllByRole("img")).toHaveLength(lot.length);
    expect(screen.getByTestId("piatto")).toHaveTextContent("19,00");
    await user.click(screen.getByRole("button", { name: "Prossimo lotto" }));
    expect(screen.getByText("Lotto 2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Annulla l'ultima azione" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Si annulla la vendita");
    await user.click(screen.getByRole("button", { name: "Annulla l'azione" }));
    await waitFor(() => expect(screen.getByTestId("piatto")).toHaveTextContent("15,00"));
    expect(lotCards(saved().events, saved().secret)).toEqual(lot);
  });

  it("chi conduce conta prima di aggiudicare: lo vedono tutti, e un rilancio azzera il conto", async () => {
    const { store, game } = await newGame();
    const { desk, phone, tv } = await openAll();
    await user.click(phone.getByRole("button", { name: /Bruno/ }));
    await user.click(await phone.findByRole("button", { name: /^Offri 0,50/ }));
    await tv.findByText("0,50 €");
    await user.click(desk.getByRole("button", { name: "E uno…" }));
    await tv.findByText("E uno…");
    await phone.findByText("Bruno, e uno…");
    await user.click(desk.getByRole("button", { name: "E due…" }));
    await tv.findByText("E due…");
    expect(desk.getByRole("button", { name: /ora aggiudica/ })).toBeDisabled();
    await act(() => store.play(game.id, { type: "bid", playerId: "p2", lot: 1, cents: 150 }));
    await waitFor(() => expect(tv.queryByText("E due…")).toBeNull());
    expect(desk.getByRole("button", { name: "E uno…" })).toBeEnabled();
  });

  it("si offre dal telefono: la TV lo mostra e chi conduce aggiudica con un tocco", async () => {
    await newGame();
    const { desk, phone, tv } = await openAll();
    await user.click(phone.getByRole("button", { name: /Bruno/ }));
    const mine = within(await phone.findByRole("region", { name: "Le mie carte" }));
    const hand = state().hands.p1;
    for (const c of hand) expect(mine.getByRole("img", { name: nameOf(c) })).toBeInTheDocument();

    await user.type(phone.getByLabelText(/La tua offerta/), "3");
    await user.click(phone.getByRole("button", { name: "Offri" }));
    await phone.findByText("La tua offerta è la più alta");
    const stage = tv.getByRole("region", { name: "Asta" });
    expect(stage).toHaveTextContent("3,00");
    expect(stage).toHaveTextContent("Bruno");
    expect(state().potCents).toBe(1500);

    const lot = lotCards(saved().events, saved().secret);
    await user.click(desk.getByRole("button", { name: /Aggiudicato a Bruno per 3,00/ }));
    await phone.findByText(/Il lotto 1 è tuo/);
    expect(state().sales[0]).toMatchObject({ playerId: "p1", cents: 300, cards: lot });
    expect(tv.getByTestId("piatto")).toHaveTextContent("18,00");
    const board = tv.getByRole("list", { name: "Tutte le carte" });
    expect(within(board).queryAllByRole("img")).toHaveLength(0);
    expect(within(stage).queryAllByRole("img", { name: new RegExp(lot.map(nameOf).join("|")) })).toHaveLength(0);
  });

  it("le carte partono coperte e ognuno sceglie quali mostrare, su TV, banco e telefoni", async () => {
    const { store, game } = await newGame();
    const { desk, phone, tv } = await openAll();
    await user.click(phone.getByRole("button", { name: /Bruno/ }));
    const board = within(tv.getByRole("list", { name: "Tutte le carte" }));
    const [first, second] = state().hands.p1;
    const others = within(await phone.findByRole("region", { name: "Carte degli altri" }));
    expect(others.queryAllByRole("button")).toHaveLength(0);
    expect(others.getAllByText("3 coperte")).toHaveLength(2);
    expect(board.queryAllByRole("img")).toHaveLength(0);

    const toggle = (c: number) => phone.getByRole("button", { name: `${nameOf(c)}: mostra a tutti` });
    await user.click(toggle(first));
    await waitFor(() => expect(toggle(first)).toHaveAttribute("aria-pressed", "true"));
    expect(toggle(second)).toHaveAttribute("aria-pressed", "false");
    expect(board.getAllByRole("img").map((x) => x.getAttribute("aria-label"))).toEqual([nameOf(first)]);
    expect(board.getByText("Bruno")).toBeInTheDocument();

    // quelle mostrate dagli altri si vedono sul telefono e sul banco
    await store.append(game.id, [{ type: "cards_shown", playerId: "p2", cards: [state().hands.p2[0]], shown: true }], saved().events.length, false);
    expect(await others.findByRole("img", { name: nameOf(state().hands.p2[0]) })).toBeInTheDocument();
    await user.click(desk.getByRole("button", { name: /Carla.*1 mostrata/ }));
    const sheet = within(screen.getByRole("dialog", { name: "Carte di Carla" }));
    expect(sheet.getAllByRole("img").map((x) => x.getAttribute("aria-label"))).toEqual([nameOf(state().hands.p2[0])]);
    await user.keyboard("{Escape}");

    await user.click(phone.getByRole("button", { name: "Mostra tutte" }));
    await waitFor(() => expect(board.getAllByRole("img")).toHaveLength(4));
    await user.click(phone.getByRole("button", { name: "Copri tutte" }));
    await waitFor(() => expect(board.getAllByRole("img")).toHaveLength(1));
  });

  it("chi conduce non vede le carte coperte di uno scambio tra altri", async () => {
    const { store, game } = await newGame();
    const [give, take] = [state().hands.p1[0], state().hands.p2[0]];
    await store.append(
      game.id,
      [
        { type: "cards_shown", playerId: "p2", cards: [take], shown: true },
        { type: "trade_offered", id: "t", playerId: "p1", to: "p2", give: [give], take: [take], cents: 0 },
      ],
      1,
      false,
    );
    render(<MercanteGamePage />);
    await screen.findByLabelText(`Bruno dà una carta coperta, Carla dà ${nameOf(take)}`);
    expect(screen.queryByRole("img", { name: nameOf(give) })).toBeNull();
  });

  it("chi conduce registra uno scambio di carte coperte scrivendo il numero, senza vedere le altre", async () => {
    await newGame();
    render(<MercanteGamePage />);
    await user.click(await screen.findByRole("button", { name: "Registra uno scambio" }));
    const sheet = within(screen.getByRole("dialog", { name: "Registra uno scambio" }));
    await user.click(within(sheet.getByRole("radiogroup", { name: "Chi dà" })).getByRole("radio", { name: "Bruno" }));
    await user.click(within(sheet.getByRole("radiogroup", { name: "Con chi" })).getByRole("radio", { name: "Carla" }));
    expect(sheet.queryAllByRole("img")).toHaveLength(0);
    const [card, wrong] = [state().hands.p1[0], state().hands.p2[0]];
    const number = sheet.getByLabelText("Numero della carta coperta di Bruno");
    await user.type(number, `${wrong}{Enter}`);
    expect(sheet.getByRole("alert")).toHaveTextContent(`Bruno non ha la carta ${wrong}`);
    await user.clear(number);
    await user.type(number, `${card}{Enter}`);
    expect(sheet.getAllByRole("img")).toHaveLength(1);
    await user.click(sheet.getByRole("button", { name: "Fatto: registra" }));
    await waitFor(() => expect(state().hands.p2).toContain(card));
  });

  it("uno scambio proposto dal telefono si accetta anche a voce, dal banco", async () => {
    const { store, game } = await newGame();
    const { desk, phone } = await openAll();
    await user.click(phone.getByRole("button", { name: /Bruno/ }));
    await user.click(await phone.findByRole("button", { name: "Scambia" }));
    const [mine, theirs] = [state().hands.p1[0], state().hands.p2[0]];
    const sheet = within(screen.getByRole("dialog", { name: "Proponi uno scambio" }));
    await user.click(sheet.getByRole("radio", { name: "Carla" }));
    // si chiedono solo le carte mostrate
    expect(sheet.queryByRole("button", { name: nameOf(theirs) })).toBeNull();
    expect(sheet.getByText(/Carla ne ha 3 coperte/)).toBeInTheDocument();
    await store.append(game.id, [{ type: "cards_shown", playerId: "p2", cards: [theirs], shown: true }], saved().events.length, false);
    await sheet.findByRole("button", { name: nameOf(theirs) });
    await user.click(sheet.getByRole("button", { name: nameOf(mine) }));
    await user.click(sheet.getByRole("button", { name: nameOf(theirs) }));
    await user.type(sheet.getByLabelText("Soldi (€)"), "1,50");
    await user.click(sheet.getByRole("button", { name: "Manda la proposta" }));
    await phone.findByRole("button", { name: "Ritira la proposta" });

    await user.click(desk.getByRole("button", { name: "Carla accetta" }));
    await waitFor(() => expect(state().hands.p1).toContain(theirs));
    expect(state().shown).toEqual([]); // adesso è di Bruno: decide lui
    expect(state().hands.p2).toContain(mine);
    expect(state().tradeNet).toEqual({ p0: 0, p1: -150, p2: 150 });
    expect(state().potCents).toBe(1500);
  });

  it("finite le carte si rivede la divisione, si gira e si scoprono i cinque premi, anche sulla TV", async () => {
    const { store, game } = await newGame();
    await sellAll(store, game.id);
    const { desk, tv } = await openAll();

    await user.click(desk.getByRole("radio", { name: "Conservativo" }));
    await user.click(desk.getByRole("button", { name: "Più al quarto" }));
    const out = callsAhead(state(), saved().secret)[0];
    await user.click(desk.getByRole("button", { name: "Gira la prima carta" }));
    expect(await desk.findByText(/Ne mancano 34/)).toBeInTheDocument();
    expect(state().split).toEqual([26, 26, 23, 25]);
    expect(within(tv.getByRole("region", { name: "Estrazione" })).getByRole("img", { name: nameOf(out) })).toBeInTheDocument();
    expect(within(tv.getByRole("list", { name: "Tutte le carte" })).getByRole("img", { name: `${nameOf(out)}, uscita` })).toBeInTheDocument();

    await user.click(desk.getByRole("button", { name: "Salta ai premi" }));
    for (const p of ["quarto premio", "terzo premio", "secondo premio", "primo premio e premio del tonto"]) await user.click(await desk.findByRole("button", { name: `Scopri: ${p}` }));
    expect(await desk.findByRole("region", { name: "Conti finali" })).toBeInTheDocument();
    expect(within(tv.getByRole("list", { name: "I premi" })).getAllByRole("img")).toHaveLength(5);
    expect(state().phase).toBe("fine");
    expect(saved().ended).toBe(true);
  });

  it("senza il tonto i premi sono quattro, e gli ultimi due si scoprono insieme", async () => {
    const { store, game } = await newGame(false);
    await sellAll(store, game.id);
    const { desk, tv } = await openAll();
    expect(tv.queryByText(/tonto/i)).toBeNull();
    await user.click(desk.getByRole("button", { name: "Gira la prima carta" }));
    expect(await desk.findByText(/Ne mancano 35/)).toBeInTheDocument();
    await user.click(desk.getByRole("button", { name: "Salta ai premi" }));
    for (const p of ["quarto premio", "terzo premio"]) await user.click(await desk.findByRole("button", { name: `Scopri: ${p}` }));
    await tv.findByText("Una è il primo premio, l'altra è il secondo");
    await user.click(await desk.findByRole("button", { name: "Scopri: primo premio e secondo premio" }));
    expect(await desk.findByRole("region", { name: "Conti finali" })).toBeInTheDocument();
    expect(within(tv.getByRole("list", { name: "I premi" })).getAllByRole("img")).toHaveLength(4);
    expect(screen.queryByText(/tonto/i)).toBeNull();
  });

  it("chi conduce gioca: dal banco ha le sue carte e offre, ma non apre quelle degli altri", async () => {
    const { store, game } = await newGame();
    render(<MercanteGamePage />);
    await user.click(await screen.findByRole("button", { name: "Sono Anna" }));
    const mine = await screen.findByRole("region", { name: "Le mie carte" });
    for (const c of state().hands.p0) expect(within(mine).getByRole("img", { name: nameOf(c) })).toBeInTheDocument();

    await user.click(within(screen.getByRole("group", { name: "La mia offerta" })).getByRole("button", { name: /Offri 2,00/ }));
    await waitFor(() => expect(state().bids[0]).toMatchObject({ playerId: "p0", cents: 200 }));
    expect(await screen.findByRole("button", { name: /Aggiudicato a Anna per 2,00/ })).toBeEnabled();

    // Carla ha il suo telefono: le sue carte non si vedono da qui
    const load = store.load.bind(store);
    vi.spyOn(store, "load").mockImplementation(async (id) => {
      const snap = await load(id);
      return snap && { ...snap, seats: ["p0", "p2"] };
    });
    await store.append(game.id, [{ type: "unsold" }], saved().events.length, false);
    await screen.findByLabelText("collegato dal telefono", { selector: "li:nth-child(3) *" });
    await user.click(screen.getByRole("button", { name: /Carla.*speso/ }));
    let sheet = within(screen.getByRole("dialog", { name: "Carte di Carla" }));
    expect(sheet.getByText(/vede le sue carte sul suo telefono/)).toBeInTheDocument();
    expect(sheet.queryAllByRole("img")).toHaveLength(0);
    await user.keyboard("{Escape}");

    // Bruno no: gli si passa questo, e se lo si richiude le carte tornano coperte
    await user.click(screen.getByRole("button", { name: /Bruno.*speso/ }));
    sheet = within(screen.getByRole("dialog", { name: "Carte di Bruno" }));
    expect(sheet.queryAllByRole("img")).toHaveLength(0);
    await user.click(sheet.getByRole("button", { name: "Sono Bruno: fammele vedere" }));
    expect(sheet.getAllByRole("img")).toHaveLength(3);
    await user.click(sheet.getByRole("button", { name: `${nameOf(state().hands.p1[1])}: mostra a tutti` }));
    await waitFor(() => expect(state().shown).toEqual([state().hands.p1[1]]));
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: /Bruno.*speso/ }));
    expect(within(screen.getByRole("dialog", { name: "Carte di Bruno" })).getAllByRole("img")).toHaveLength(1);
  });

  it("dallo storico chi conduce torna a un punto qualsiasi; le carte mostrate intanto restano mostrate", async () => {
    const { store, game } = await newGame();
    const mine = state().hands.p2[0];
    for (const [playerId, cents] of [["p0", 100], ["p1", 200], ["p2", 300]] as const)
      await store.append(game.id, [{ type: "sold", playerId, cents, cards: lotCards(saved().events, saved().secret) }], saved().events.length, false);
    await store.append(game.id, [{ type: "cards_shown", playerId: "p2", cards: [mine], shown: true }], 4, false);
    const second = state().sales[1].cards;
    render(<MercanteGamePage />);
    await user.click(await screen.findByRole("button", { name: "Storico" }));
    const list = within(screen.getByRole("dialog", { name: "Storico" }));
    expect(list.getAllByRole("listitem").map((x) => x.textContent!.match(/Lotto \d a \w+?(?=\d)/)?.[0])).toEqual(["Lotto 3 a Carla", "Lotto 2 a Bruno", "Lotto 1 a Anna"]);
    await user.click(list.getByRole("button", { name: "Torna a prima di: Lotto 2 a Bruno" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Si annulla «Lotto 2 a Bruno» e l'azione venuta dopo");
    await user.click(screen.getByRole("button", { name: "Torna indietro" }));
    await waitFor(() => expect(state().sales).toHaveLength(1));
    await waitFor(() => expect(state().shown).toEqual([mine]));
    expect(lotCards(saved().events, saved().secret)).toEqual(second); // torna all'asta lo stesso lotto
    expect(await screen.findByText("Lotto 2")).toBeInTheDocument();
  });

  it("chi conduce non aggiudica alla cieca se intanto è arrivata un'offerta più alta", async () => {
    const { store, game } = await newGame();
    render(<MercanteGamePage />);
    await user.click(await screen.findByRole("radio", { name: /Anna/ }));
    // un'altra offerta entra nel database, ma lo schermo non l'ha ancora vista
    const append = store.append.bind(store);
    vi.spyOn(store, "append").mockImplementationOnce(async (id, events, expected, ended) => {
      await store.claim(game.id, "p1");
      await store.play(game.id, { type: "bid", playerId: "p1", lot: 1, cents: 700 });
      return append(id, events, expected, ended);
    });
    await user.click(screen.getByRole("button", { name: /Aggiudicato a Anna/ }));
    expect(await screen.findByText(/È appena arrivata un'altra offerta/)).toBeInTheDocument();
    expect(state().sales).toHaveLength(0);
  });

  it("sul tabellone del telefono ci sono le proprie carte, su quello della TV no", async () => {
    await newGame();
    const { phone, tv } = await openAll();
    await user.click(phone.getByRole("button", { name: /Bruno/ }));
    const mine = state().hands.p1;
    const board = within(await phone.findByRole("region", { name: "Tabellone" }));
    expect(board.getAllByRole("img").map((x) => x.getAttribute("aria-label")).sort()).toEqual(mine.map(nameOf).sort());
    expect(board.getAllByText("Tu")).toHaveLength(mine.length);
    expect(within(tv.getByRole("list", { name: "Tutte le carte" })).queryAllByRole("img")).toHaveLength(0);
    await user.click(board.getByRole("button", { name: nameOf(mine[0]) }));
    expect(screen.getByRole("dialog", { name: nameOf(mine[0]) })).toBeInTheDocument();
  });

  it("chi conduce aggiudica da qualunque scheda, e la correzione a voce non passa al lotto dopo", async () => {
    const { store, game } = await newGame();
    render(<MercanteGamePage />);
    await user.click(await screen.findByRole("radio", { name: /Carla/ }));
    await user.click(screen.getByRole("button", { name: /Aggiungi 5,00/ }));
    await user.click(screen.getByRole("button", { name: /Aggiungi 0,50/ }));
    await user.click(within(screen.getByRole("navigation", { name: "Schede della partita" })).getByRole("button", { name: "Tabellone" }));
    await user.click(screen.getByRole("button", { name: /Aggiudicato a Carla per 5,50/ }));
    await user.click(await screen.findByRole("button", { name: "Prossimo lotto" }));
    expect(state().sales[0]).toMatchObject({ playerId: "p2", cents: 550 });
    expect(screen.getByRole("button", { name: "Scegli a chi va" })).toBeDisabled();

    // una correzione si può buttare: torna l'offerta dei telefoni
    await store.claim(game.id, "p1");
    await act(() => store.play(game.id, { type: "bid", playerId: "p1", lot: 2, cents: 150 }));
    await user.click(screen.getByRole("radio", { name: /Anna/ }));
    expect(screen.getByRole("button", { name: /Aggiudicato a Anna per 1,50/ })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Usa la più alta" }));
    expect(screen.getByRole("button", { name: /Aggiudicato a Bruno per 1,50/ })).toBeEnabled();
  });

  it("non tocca le partite di Bestia salvate sul dispositivo", async () => {
    window.localStorage.setItem("bestia:games", '[{"id":"x"}]');
    await newGame();
    render(<MercanteGamePage />);
    await screen.findByRole("region", { name: "Asta" });
    expect(window.localStorage.getItem("bestia:games")).toBe('[{"id":"x"}]');
  });
});
