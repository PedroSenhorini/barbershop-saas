import { describe, expect, it } from "vitest";
import { countByService, orderServices } from "./service-order";

const s = (id: string, name: string, price: number) => ({ id, name, price });
const list = [
  s("a", "Sobrancelha", 20),
  s("b", "Barba", 35),
  s("c", "Corte Masculino", 45),
  s("d", "Corte + Barba", 70),
];

describe("orderServices", () => {
  it("mais pedido primeiro", () => {
    expect(orderServices(list, { b: 9, d: 4 }).map((x) => x.id)).toEqual(["b", "d", "c", "a"]);
  });

  it("sem histórico: cortes primeiro, depois por preço", () => {
    expect(orderServices(list, {}).map((x) => x.id)).toEqual(["c", "d", "a", "b"]);
  });

  it("não altera a lista original", () => {
    orderServices(list, { d: 1 });
    expect(list[0].id).toBe("a");
  });
});

describe("countByService", () => {
  it("conta e ignora agendamento sem serviço", () => {
    expect(countByService([{ service_id: "a" }, { service_id: "a" }, { service_id: null }])).toEqual({ a: 2 });
  });
});
