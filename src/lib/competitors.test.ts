import { describe, expect, it } from "vitest";
import { COMPETITORS, TALCO_ENTRY_PRICE, findCompetitor } from "./competitors";
import { PLAN_CATALOG } from "./plan";
import { RESERVED_SLUGS } from "./slugs";

describe("competitors", () => {
  it("tem Fio, BarbeiroApp e AppBarber, com slugs únicos", () => {
    const slugs = COMPETITORS.map((c) => c.slug);
    expect(slugs).toEqual(["fio", "barbeiroapp", "appbarber"]);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("todo dado de concorrente traz a fonte oficial e a data em que foi conferido", () => {
    for (const c of COMPETITORS) {
      expect(c.officialUrl.startsWith("https://")).toBe(true);
      expect(c.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(c.entryPrice.length).toBeGreaterThan(0);
    }
  });

  it("toda linha da tabela tem rótulo, o que o Talco faz e o que o concorrente faz", () => {
    for (const c of COMPETITORS) {
      expect(c.rows.length).toBeGreaterThanOrEqual(8);
      for (const r of c.rows) {
        expect(r.label.trim()).not.toBe("");
        expect(r.talco.trim()).not.toBe("");
        expect(r.theirs.trim()).not.toBe("");
      }
    }
  });

  it("diz com honestidade quando o concorrente é melhor e quando o Talco é", () => {
    for (const c of COMPETITORS) {
      expect(c.theirsBetter.length).toBeGreaterThanOrEqual(2);
      expect(c.talcoBetter.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("o preço do Talco vem do catálogo de planos, para não envelhecer sozinho", () => {
    const individual = PLAN_CATALOG[0];
    expect(TALCO_ENTRY_PRICE).toContain(String(individual.price).replace(".", ","));
  });

  it("findCompetitor acha pelo slug e devolve undefined para o que não existe", () => {
    expect(findCompetitor("fio")?.name).toBe("Fio");
    expect(findCompetitor("nao-existe")).toBeUndefined();
  });

  it("comparar é endereço reservado, para nenhuma barbearia usar esse link", () => {
    expect(RESERVED_SLUGS.has("comparar")).toBe(true);
  });
});
