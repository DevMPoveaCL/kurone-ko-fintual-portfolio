import { Stock } from "./stock";

/** How many shares of a Stock the portfolio currently owns. */
export interface Holding {
  stock: Stock;
  shares: number;
}

/**
 * Target share of the portfolio's total value for one Stock, as a fraction:
 * 0.4 means 40%. All the weights of a portfolio must add up to 1.
 */
export interface AllocationTarget {
  stock: Stock;
  weight: number;
}

/**
 * One trade proposed by `rebalance()`.
 * - `shares`: how many shares to trade, always positive (fractional allowed).
 * - `value`: money moved by the trade at the current price, always positive.
 */
export interface RebalanceOrder {
  symbol: string;
  action: "BUY" | "SELL";
  shares: number;
  value: number;
}

export interface RebalanceOptions {
  /**
   * Trades worth less than this amount are skipped. Real brokers charge fees
   * or have minimum order sizes, so moving a few cents is not worth it.
   * Defaults to 0 (every non-zero difference produces an order).
   */
  minTradeValue?: number;
}

/**
 * Floating point arithmetic is not exact (0.1 + 0.2 !== 0.3), so the sum of
 * the weights and the trade values are compared with a small tolerance.
 */
const EPSILON = 1e-9;

/**
 * A collection of stock holdings plus the allocation it is aiming for.
 *
 * Thinking process:
 * 1. "Balanced" is defined in money, not in shares: each Stock should be worth
 *    `weight * totalValue`, where totalValue = Σ shares × currentPrice.
 * 2. For each Stock, `target value - current value` tells the direction:
 *    positive means BUY, negative means SELL, and dividing by the price turns
 *    money into shares.
 * 3. Selling and buying the same total value keeps the portfolio's value the
 *    same, so the plan needs no extra cash and leaves none over.
 *
 * `rebalance()` only *proposes* the orders. It does not change the holdings,
 * because executing trades (broker calls, partial fills, fees) is a
 * different responsibility.
 */
export class Portfolio {
  /** Keyed by symbol so each Stock appears at most once. */
  private readonly positions = new Map<string, Holding>();
  private readonly allocation = new Map<string, AllocationTarget>();

  constructor(holdings: Holding[], allocation: AllocationTarget[]) {
    for (const holding of holdings) {
      const { symbol } = holding.stock;
      if (!Number.isFinite(holding.shares) || holding.shares < 0) {
        throw new RangeError(
          `Invalid shares for ${symbol}: ${holding.shares}. Shares must be a non-negative finite number.`,
        );
      }
      if (this.positions.has(symbol)) {
        throw new Error(`Duplicate holding for ${symbol}.`);
      }
      this.positions.set(symbol, { stock: holding.stock, shares: holding.shares });
    }

    // An empty allocation cannot add up to 100%, and "sell everything" is
    // better expressed explicitly than by accident.
    if (allocation.length === 0) {
      throw new Error("Allocation must contain at least one stock.");
    }

    let totalWeight = 0;
    for (const target of allocation) {
      const { symbol } = target.stock;
      if (!(target.weight >= 0 && target.weight <= 1)) {
        throw new RangeError(
          `Invalid weight for ${symbol}: ${target.weight}. Weights must be between 0 and 1.`,
        );
      }
      if (this.allocation.has(symbol)) {
        throw new Error(`Duplicate allocation for ${symbol}.`);
      }
      this.allocation.set(symbol, { stock: target.stock, weight: target.weight });
      totalWeight += target.weight;
    }

    if (Math.abs(totalWeight - 1) > EPSILON) {
      throw new RangeError(`Allocation weights must add up to 1 (100%), got ${totalWeight}.`);
    }
  }

  /** Market value of everything the portfolio holds, at current prices. */
  totalValue(): number {
    let total = 0;
    for (const { stock, shares } of this.positions.values()) {
      total += shares * stock.currentPrice();
    }
    return total;
  }

  /** Read-only snapshot of the holdings, in the order they were given. */
  holdings(): { symbol: string; shares: number }[] {
    return [...this.positions.values()].map(({ stock, shares }) => ({
      symbol: stock.symbol,
      shares,
    }));
  }

  /**
   * Lists which Stocks to sell and which to buy so that the value of each
   * Stock matches its allocation weight.
   *
   * - Held stocks that are not in the allocation have a target of 0, so they
   *   are sold completely.
   * - Allocated stocks that are not held yet are bought from scratch.
   * - Sells come first: in practice selling frees the cash the buys need.
   *
   * @example
   * // 40% META / 60% AAPL, holding 10 META @100 and 5 AAPL @200 (total 2000)
   * portfolio.rebalance();
   * // [{ symbol: "META", action: "SELL", shares: 2, value: 200 },
   * //  { symbol: "AAPL", action: "BUY",  shares: 1, value: 200 }]
   */
  rebalance(options: RebalanceOptions = {}): RebalanceOrder[] {
    const minTradeValue = options.minTradeValue ?? 0;
    if (!Number.isFinite(minTradeValue) || minTradeValue < 0) {
      throw new RangeError(
        `minTradeValue must be a non-negative finite number, got ${minTradeValue}.`,
      );
    }

    const total = this.totalValue();
    const sells: RebalanceOrder[] = [];
    const buys: RebalanceOrder[] = [];

    // Every symbol that is either held or targeted. Holdings first, then new
    // allocations, so the output order is stable and easy to predict.
    const symbols = new Set([...this.positions.keys(), ...this.allocation.keys()]);

    for (const symbol of symbols) {
      const holding = this.positions.get(symbol);
      const target = this.allocation.get(symbol);
      // At least one of the two exists because the symbol came from them.
      const stock = (holding?.stock ?? target?.stock) as Stock;
      const price = stock.currentPrice();

      const currentValue = (holding?.shares ?? 0) * price;
      const targetValue = (target?.weight ?? 0) * total;
      const difference = targetValue - currentValue;
      const value = Math.abs(difference);

      // Already on target (within rounding noise) or too small to bother.
      if (value <= EPSILON || value < minTradeValue) continue;

      // Liquidating a position sells exactly the shares held, instead of a
      // value / price division that could leave a tiny rounding remainder.
      const sellsEverything = targetValue === 0 && holding !== undefined;
      const order: RebalanceOrder = {
        symbol,
        action: difference > 0 ? "BUY" : "SELL",
        shares: sellsEverything ? holding.shares : value / price,
        value,
      };
      (order.action === "SELL" ? sells : buys).push(order);
    }

    return [...sells, ...buys];
  }
}
