import { describe, expect, it } from "vitest";
import { Portfolio, type RebalanceOrder } from "../src/portfolio";
import { Stock } from "../src/stock";

/** Suma la plata que mueven las órdenes. */
const sum = (orders: RebalanceOrder[]) => orders.reduce((total, order) => total + order.value, 0);

/** Vista compacta de una orden, para que cada aserción se lea como un comprobante de compra/venta. */
const ticket = (order: RebalanceOrder) => ({
  symbol: order.symbol,
  action: order.action,
  shares: Number(order.shares.toFixed(6)),
  value: Number(order.value.toFixed(2)),
});

describe("Stock", () => {
  it("entrega el último precio disponible", () => {
    const meta = new Stock("META", 100);
    expect(meta.currentPrice()).toBe(100);

    meta.updatePrice(120);
    expect(meta.currentPrice()).toBe(120);
  });

  it.each([0, -5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rechaza el precio inválido %s y conserva el anterior",
    (price) => {
      expect(() => new Stock("META", price)).toThrow(
        `Invalid price for META: ${price}. Prices must be positive finite numbers.`,
      );
      const meta = new Stock("META", 100);
      expect(() => meta.updatePrice(price)).toThrow(
        `Invalid price for META: ${price}. Prices must be positive finite numbers.`,
      );
      expect(meta.currentPrice()).toBe(100);
    },
  );
});

describe("Portfolio.rebalance", () => {
  it("vende la acción que sobra y compra la que falta (40% META, 60% AAPL)", () => {
    const meta = new Stock("META", 100);
    const aapl = new Stock("AAPL", 200);
    // 10 META × 100 = 1000 y 5 AAPL × 200 = 1000 → hoy está 50/50, total 2000.
    const portfolio = new Portfolio(
      [
        { stock: meta, shares: 10 },
        { stock: aapl, shares: 5 },
      ],
      [
        { stock: meta, weight: 0.4 },
        { stock: aapl, weight: 0.6 },
      ],
    );

    // Meta: META 800 (8 acciones), AAPL 1200 (6 acciones).
    expect(portfolio.rebalance().map(ticket)).toEqual([
      { symbol: "META", action: "SELL", shares: 2, value: 200 },
      { symbol: "AAPL", action: "BUY", shares: 1, value: 200 },
    ]);
  });

  it("no propone órdenes si el portafolio ya está balanceado", () => {
    const meta = new Stock("META", 100);
    const aapl = new Stock("AAPL", 200);
    const portfolio = new Portfolio(
      [
        { stock: meta, shares: 8 },
        { stock: aapl, shares: 6 },
      ],
      [
        { stock: meta, weight: 0.4 },
        { stock: aapl, weight: 0.6 },
      ],
    );

    expect(portfolio.rebalance()).toEqual([]);
  });

  it("vende completa una acción que se tiene pero no está en la distribución", () => {
    const meta = new Stock("META", 100);
    const tsla = new Stock("TSLA", 50);
    const portfolio = new Portfolio(
      [
        { stock: meta, shares: 10 },
        { stock: tsla, shares: 20 },
      ],
      [{ stock: meta, weight: 1 }],
    );

    expect(portfolio.rebalance().map(ticket)).toEqual([
      { symbol: "TSLA", action: "SELL", shares: 20, value: 1000 },
      { symbol: "META", action: "BUY", shares: 10, value: 1000 },
    ]);
  });

  it("compra desde cero una acción de la distribución que aún no se tiene", () => {
    const meta = new Stock("META", 100);
    const aapl = new Stock("AAPL", 250);
    const portfolio = new Portfolio(
      [{ stock: meta, shares: 10 }],
      [
        { stock: meta, weight: 0.5 },
        { stock: aapl, weight: 0.5 },
      ],
    );

    expect(portfolio.rebalance().map(ticket)).toEqual([
      { symbol: "META", action: "SELL", shares: 5, value: 500 },
      { symbol: "AAPL", action: "BUY", shares: 2, value: 500 },
    ]);
  });

  it("usa el precio vigente al momento de llamar a rebalance", () => {
    const meta = new Stock("META", 100);
    const aapl = new Stock("AAPL", 100);
    const portfolio = new Portfolio(
      [
        { stock: meta, shares: 5 },
        { stock: aapl, shares: 5 },
      ],
      [
        { stock: meta, weight: 0.5 },
        { stock: aapl, weight: 0.5 },
      ],
    );
    expect(portfolio.rebalance()).toEqual([]);

    // META duplica su precio: 5 × 200 = 1000 vs AAPL 500 → total 1500, meta 750 cada una.
    meta.updatePrice(200);
    expect(portfolio.rebalance().map(ticket)).toEqual([
      { symbol: "META", action: "SELL", shares: 1.25, value: 250 },
      { symbol: "AAPL", action: "BUY", shares: 2.5, value: 250 },
    ]);
  });

  it("permite fracciones de acción cuando la meta no da un número entero", () => {
    const meta = new Stock("META", 300);
    const aapl = new Stock("AAPL", 70);
    const portfolio = new Portfolio(
      [{ stock: meta, shares: 1 }],
      [
        { stock: meta, weight: 0.4 },
        { stock: aapl, weight: 0.6 },
      ],
    );

    // Total 300 → META 120 (0,4 acciones), AAPL 180 (2,571429 acciones).
    expect(portfolio.rebalance().map(ticket)).toEqual([
      { symbol: "META", action: "SELL", shares: 0.6, value: 180 },
      { symbol: "AAPL", action: "BUY", shares: 2.571429, value: 180 },
    ]);
  });

  it("no propone órdenes en un portafolio vacío, porque no hay plata que repartir", () => {
    const meta = new Stock("META", 100);
    const portfolio = new Portfolio([], [{ stock: meta, weight: 1 }]);

    expect(portfolio.totalValue()).toBe(0);
    expect(portfolio.rebalance()).toEqual([]);
  });

  it("no necesita plata extra: lo vendido paga exactamente lo comprado", () => {
    // Precios con decimales y una mezcla de casos: venta total, parcial y compra nueva.
    const meta = new Stock("META", 312.47);
    const aapl = new Stock("AAPL", 189.91);
    const tsla = new Stock("TSLA", 251.05);
    const nvda = new Stock("NVDA", 131.38);
    const portfolio = new Portfolio(
      [
        { stock: meta, shares: 3.5 },
        { stock: aapl, shares: 7 },
        { stock: tsla, shares: 2 },
      ],
      [
        { stock: meta, weight: 0.1 },
        { stock: aapl, weight: 0.15 },
        { stock: nvda, weight: 0.75 },
      ],
    );
    const before = portfolio.totalValue();
    const orders = portfolio.rebalance();

    const sold = sum(orders.filter((o) => o.action === "SELL"));
    const bought = sum(orders.filter((o) => o.action === "BUY"));
    expect(sold).toBeGreaterThan(0);
    expect(bought).toBeCloseTo(sold, 9);
    expect(portfolio.totalValue()).toBe(before);
  });

  it("solo propone órdenes: nunca modifica las posiciones", () => {
    const meta = new Stock("META", 100);
    const aapl = new Stock("AAPL", 200);
    const portfolio = new Portfolio(
      [
        { stock: meta, shares: 10 },
        { stock: aapl, shares: 5 },
      ],
      [
        { stock: meta, weight: 0.4 },
        { stock: aapl, weight: 0.6 },
      ],
    );

    portfolio.rebalance();

    expect(portfolio.holdings()).toEqual([
      { symbol: "META", shares: 10 },
      { symbol: "AAPL", shares: 5 },
    ]);
    expect(portfolio.totalValue()).toBe(2000);
  });
});

describe("Validaciones de Portfolio", () => {
  it("rechaza dos objetos Stock distintos con el mismo símbolo, porque podrían tener precios distintos", () => {
    const heldMeta = new Stock("META", 100);
    const otherMeta = new Stock("META", 120);
    expect(
      () => new Portfolio([{ stock: heldMeta, shares: 1 }], [{ stock: otherMeta, weight: 1 }]),
    ).toThrow(
      "META appears as two different Stock objects. Holdings and allocation must share the same Stock so they read the same price.",
    );
  });

  const meta = new Stock("META", 100);
  const aapl = new Stock("AAPL", 200);

  it("rechaza una distribución cuyos pesos no suman 100%", () => {
    expect(
      () =>
        new Portfolio(
          [],
          [
            { stock: meta, weight: 0.4 },
            { stock: aapl, weight: 0.5 },
          ],
        ),
    ).toThrow("Allocation weights must add up to 1 (100%), got 0.9.");
  });

  it("acepta pesos que suman 1 con ruido decimal (0.1 + 0.2 + 0.7)", () => {
    expect(
      () =>
        new Portfolio(
          [],
          [
            { stock: meta, weight: 0.1 },
            { stock: aapl, weight: 0.2 },
            { stock: new Stock("NVDA", 10), weight: 0.7 },
          ],
        ),
    ).not.toThrow();
  });

  it.each([-0.1, 1.1, Number.NaN])("rechaza el peso %s", (weight) => {
    expect(() => new Portfolio([], [{ stock: meta, weight }])).toThrow(
      `Invalid weight for META: ${weight}. Weights must be between 0 and 1.`,
    );
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])("rechaza la cantidad de acciones %s", (shares) => {
    expect(() => new Portfolio([{ stock: meta, shares }], [{ stock: meta, weight: 1 }])).toThrow(
      `Invalid shares for META: ${shares}. Shares must be a non-negative finite number.`,
    );
  });

  it("rechaza el mismo símbolo repetido en las posiciones", () => {
    expect(
      () =>
        new Portfolio(
          [
            { stock: meta, shares: 1 },
            { stock: meta, shares: 2 },
          ],
          [{ stock: meta, weight: 1 }],
        ),
    ).toThrow("Duplicate holding for META.");
  });

  it("rechaza el mismo símbolo repetido en la distribución", () => {
    expect(
      () =>
        new Portfolio(
          [],
          [
            { stock: meta, weight: 0.5 },
            { stock: meta, weight: 0.5 },
          ],
        ),
    ).toThrow("Duplicate allocation for META.");
  });

  it("rechaza una distribución vacía", () => {
    expect(() => new Portfolio([{ stock: meta, shares: 1 }], [])).toThrow(
      "Allocation must contain at least one stock.",
    );
  });
});
