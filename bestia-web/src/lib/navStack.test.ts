import { beforeEach, describe, expect, it } from "vitest";
import { backAria, labelFor, navSnapshot, previousOf, resetNavForTests, visit } from "./navStack";

const prev = (current: string) => previousOf(current, navSnapshot());

beforeEach(() => resetNavForTests());

describe("pila delle pagine visitate", () => {
  it("ricorda da dove si arriva e torna indietro di un passo", () => {
    visit("/");
    visit("/storico");
    visit("/statistiche");
    expect(prev("/statistiche")).toBe("/storico");
    visit("/storico"); // indietro
    expect(prev("/storico")).toBe("/");
  });

  it("al primo disegno della pagina nuova (non ancora registrata) indica già quella precedente", () => {
    visit("/bustine");
    expect(prev("/armadietto")).toBe("/bustine");
  });

  it("senza pagine prima (link aperto da fuori) non c'è un indietro dentro l'app", () => {
    expect(prev("/statistiche")).toBeNull();
    visit("/statistiche");
    expect(prev("/statistiche")).toBeNull();
  });

  it("le pagine dei codici sono di passaggio: non ci si torna", () => {
    visit("/");
    visit("/g/KX7P2");
    expect(prev("/gioca/x")).toBeNull();
    visit("/gioca/x"); // la pagina del codice è stata sostituita (router.replace)
    expect(prev("/gioca/x")).toBe("/");
  });

  it("dà un nome alle pagine per l'etichetta del tasto", () => {
    expect(labelFor("/")).toBe("Home");
    expect(labelFor("/bestia")).toBe("Bestia");
    expect(labelFor("/account")).toBe("Profilo");
    expect(labelFor("/compagnie/abc")).toBe("Compagnia");
    expect(labelFor("/compagnie/abc/statistiche")).toBe("Statistiche");
    expect(labelFor("/compagnie/abc/vetrina/m1")).toBe("Vetrina");
    expect(labelFor("/gioca/abc")).toBe("Partita");
    expect(labelFor("/qualcosa")).toBe("Indietro");
    expect(backAria("Home")).toBe("Torna alla home");
    expect(backAria("Indietro")).toBe("Torna indietro");
  });
});
