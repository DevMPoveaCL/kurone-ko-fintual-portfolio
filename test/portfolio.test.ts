import { describe, expect, it } from "vitest";
import { Portfolio, type RebalanceOrder } from "../src/portfolio";
import { Stock } from "../src/stock";

const sum = (orders: RebalanceOrder[]) => orders.reduce((total, order) => total + order.value, 0);

/** Compact view of an order so assertions read like a trade ticket. */
const ticket = (order: RebalanceOrder) => ({
  symbol: order.symbol,
  action: order.action,
  shares: Number(order.shares.toFixed(6)),
  value: Number(order.value.toFixed(2)),
});

describe("Stock", () => {
  it("returns the last available price", () => {
    const meta = new Stock("META", 100);
    expect(meta.currentPrice()).toBe(100);

    meta.updatePrice(120);
    expect(meta.currentPrice()).toBe(120);
  });

  it.each([0, -5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects the invalid price %s",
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
  it("sells the overweight stock and buys the underweight one (40% META, 60% AAPL)", () => {
    const meta = new Stock("META", 100);
    const aapl = new Stock("AAPL", 200);
    // 10 META * 100 = 1000 and 5 AAPL * 200 = 1000 -> 50/50, total 2000.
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

    // Target: META 800 (8 shares), AAPL 1200 (6 shares).
    expect(portfolio.rebalance().map(ticket)).toEqual([
      { symbol: "META", action: "SELL", shares: 2, value: 200 },
      { symbol: "AAPL", action: "BUY", shares: 1, value: 200 },
    ]);
  });

  it("returns no orders when the portfolio already matches its allocation", () => {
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

  it("sells every share of a held stock that is not part of the allocation", () => {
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

  it("buys an allocated stock that the portfolio does not hold yet", () => {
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

  it("uses the price available at the moment rebalance is called", () => {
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

    // META doubles: 5 * 200 = 1000 vs AAPL 500 -> total 1500, target 750 each.
    meta.updatePrice(200);
    expect(portfolio.rebalance().map(ticket)).toEqual([
      { symbol: "META", action: "SELL", shares: 1.25, value: 250 },
      { symbol: "AAPL", action: "BUY", shares: 2.5, value: 250 },
    ]);
  });

  it("supports fractional shares when the target value is not a whole number of shares", () => {
    const meta = new Stock("META", 300);
    const aapl = new Stock("AAPL", 70);
    const portfolio = new Portfolio(
      [{ stock: meta, shares: 1 }],
      [
        { stock: meta, weight: 0.4 },
        { stock: aapl, weight: 0.6 },
      ],
    );

    // Total 300 -> META 120 (0.4 shares), AAPL 180 (2.571429 shares).
    expect(portfolio.rebalance().map(ticket)).toEqual([
      { symbol: "META", action: "SELL", shares: 0.6, value: 180 },
      { symbol: "AAPL", action: "BUY", shares: 2.571429, value: 180 },
    ]);
  });

  it("returns no orders for an empty portfolio because there is no money to distribute", () => {
    const meta = new Stock("META", 100);
    const portfolio = new Portfolio([], [{ stock: meta, weight: 1 }]);

    expect(portfolio.totalValue()).toBe(0);
    expect(portfolio.rebalance()).toEqual([]);
  });

  it("is cash-neutral: the money from the sells pays exactly for the buys", () => {
    // Odd prices and a mix of sell-all, partial and brand-new positions.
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

  it("only proposes orders and never changes the holdings", () => {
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

describe("Portfolio validation", () => {
  it("rejects two different Stock objects for the same symbol, because each could carry another price", () => {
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

  it("rejects an allocation whose weights do not add up to 100%", () => {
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

  it("accepts weights that add up to 1 with floating point noise", () => {
    const portfolio = new Portfolio(
      [],
      [
        { stock: meta, weight: 0.1 },
        { stock: aapl, weight: 0.2 },
        { stock: new Stock("NVDA", 10), weight: 0.7 },
      ],
    );
    expect(portfolio.rebalance()).toEqual([]);
  });

  it.each([-0.1, 1.1, Number.NaN])("rejects the weight %s", (weight) => {
    expect(() => new Portfolio([], [{ stock: meta, weight }])).toThrow(
      `Invalid weight for META: ${weight}. Weights must be between 0 and 1.`,
    );
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])("rejects the share amount %s", (shares) => {
    expect(() => new Portfolio([{ stock: meta, shares }], [{ stock: meta, weight: 1 }])).toThrow(
      `Invalid shares for META: ${shares}. Shares must be a non-negative finite number.`,
    );
  });

  it("rejects the same symbol held twice", () => {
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

  it("rejects the same symbol allocated twice", () => {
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

  it("rejects an empty allocation", () => {
    expect(() => new Portfolio([{ stock: meta, shares: 1 }], [])).toThrow(
      "Allocation must contain at least one stock.",
    );
  });

});
