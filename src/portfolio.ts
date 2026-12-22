import { Stock } from "./stock";

/** Cuántas acciones de una Stock tiene hoy el portafolio. */
export interface Holding {
  stock: Stock;
  shares: number;
}

/**
 * Qué parte del valor total debería tener una Stock, como fracción:
 * 0.4 significa 40%. Los pesos de un portafolio deben sumar 1 (100%).
 */
export interface AllocationTarget {
  stock: Stock;
  weight: number;
}

/**
 * Una orden propuesta por `rebalance()`.
 * - `shares`: cuántas acciones transar, siempre positivo (se permiten fracciones).
 * - `value`: cuánta plata mueve la orden al precio actual, siempre positivo.
 */
export interface RebalanceOrder {
  symbol: string;
  action: "BUY" | "SELL";
  shares: number;
  value: number;
}

/**
 * Los decimales en computación no son exactos (0.1 + 0.2 !== 0.3). Por eso la
 * suma de pesos y los montos se comparan con una tolerancia mínima.
 */
const EPSILON = 1e-9;

/**
 * Un portafolio: las acciones que tiene (holdings) y la distribución que busca
 * (allocation, por ejemplo 40% META y 60% AAPL).
 *
 * Idea central del rebalanceo, en 3 pasos:
 * 1. "Balanceado" se mide en plata, no en cantidad de acciones: cada Stock debe
 *    valer `peso × valor total`, con valor total = Σ acciones × precio actual.
 * 2. Para cada Stock, `valor meta − valor actual` dice qué hacer:
 *    positivo = comprar (BUY), negativo = vender (SELL). Dividir por el precio
 *    convierte esa plata en cantidad de acciones.
 * 3. Lo que se vende es exactamente lo que se compra: el plan no necesita plata
 *    extra ni deja plata suelta.
 *
 * `rebalance()` solo *propone* las órdenes y no modifica el portafolio, porque
 * ejecutarlas (broker, ejecuciones parciales, comisiones) es otra responsabilidad.
 */
export class Portfolio {
  /** Indexados por símbolo, para que cada Stock aparezca una sola vez. */
  private readonly positions = new Map<string, Holding>();
  private readonly allocation = new Map<string, AllocationTarget>();

  /**
   * Valida todo al construir: si el portafolio existe, es consistente.
   * Así `rebalance()` nunca tiene que defenderse de datos inválidos.
   */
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

    // Una distribución vacía no puede sumar 100%. Si la intención es "vender
    // todo", mejor que se exprese explícitamente y no por accidente.
    if (allocation.length === 0) {
      throw new Error("Allocation must contain at least one stock.");
    }

    let totalWeight = 0;
    for (const target of allocation) {
      const { symbol } = target.stock;
      if (!Number.isFinite(target.weight) || target.weight < 0 || target.weight > 1) {
        throw new RangeError(
          `Invalid weight for ${symbol}: ${target.weight}. Weights must be between 0 and 1.`,
        );
      }
      if (this.allocation.has(symbol)) {
        throw new Error(`Duplicate allocation for ${symbol}.`);
      }
      // Dos objetos META distintos podrían tener precios distintos, y el plan
      // dependería de cuál se leyó. Se exige que sea el mismo objeto.
      const held = this.positions.get(symbol);
      if (held !== undefined && held.stock !== target.stock) {
        throw new Error(
          `${symbol} appears as two different Stock objects. Holdings and allocation must share the same Stock so they read the same price.`,
        );
      }
      this.allocation.set(symbol, { stock: target.stock, weight: target.weight });
      totalWeight += target.weight;
    }

    if (Math.abs(totalWeight - 1) > EPSILON) {
      throw new RangeError(`Allocation weights must add up to 1 (100%), got ${totalWeight}.`);
    }
  }

  /** Valor de mercado de todo lo que tiene el portafolio, a precios actuales. */
  totalValue(): number {
    let total = 0;
    for (const { stock, shares } of this.positions.values()) {
      total += shares * stock.currentPrice();
    }
    return total;
  }

  /** Copia de solo lectura de las posiciones, en el orden en que se entregaron. */
  holdings(): { symbol: string; shares: number }[] {
    return [...this.positions.values()].map(({ stock, shares }) => ({
      symbol: stock.symbol,
      shares,
    }));
  }

  /**
   * Dice qué Stocks vender y cuáles comprar para que cada una valga lo que
   * indica su peso en la distribución.
   *
   * - Una Stock que se tiene pero no está en la distribución tiene meta 0:
   *   se vende completa.
   * - Una Stock de la distribución que aún no se tiene se compra desde cero.
   * - Las ventas van primero, porque en la práctica liberan la plata que
   *   necesitan las compras.
   *
   * @example
   * // 40% META / 60% AAPL, con 10 META a 100 y 5 AAPL a 200 (total 2000)
   * portfolio.rebalance();
   * // [{ symbol: "META", action: "SELL", shares: 2, value: 200 },
   * //  { symbol: "AAPL", action: "BUY",  shares: 1, value: 200 }]
   */
  rebalance(): RebalanceOrder[] {
    const total = this.totalValue();
    const sells: RebalanceOrder[] = [];
    const buys: RebalanceOrder[] = [];

    // Todas las Stocks que se tienen o se buscan tener. Primero las que se
    // tienen y luego las nuevas, para que el orden del resultado sea predecible.
    const stocks = new Map<string, Stock>();
    for (const { stock } of [...this.positions.values(), ...this.allocation.values()]) {
      stocks.set(stock.symbol, stock);
    }

    for (const [symbol, stock] of stocks) {
      const holding = this.positions.get(symbol);
      const target = this.allocation.get(symbol);
      const price = stock.currentPrice();

      const currentValue = (holding?.shares ?? 0) * price;
      const targetValue = (target?.weight ?? 0) * total;
      const difference = targetValue - currentValue;
      const value = Math.abs(difference);

      // Ya está en su meta (salvo ruido de redondeo): no hay nada que hacer.
      if (value <= EPSILON) continue;

      // Si hay que salir completo de una posición, se venden exactamente las
      // acciones que hay, en vez de dividir monto / precio y arrastrar decimales.
      const sellsEverything = targetValue === 0 && holding !== undefined;
      const order: RebalanceOrder = {
        symbol,
        action: difference > 0 ? "BUY" : "SELL",
        shares: sellsEverything ? holding.shares : value / price,
        value,
      };
      if (order.action === "SELL") {
        sells.push(order);
      } else {
        buys.push(order);
      }
    }

    return [...sells, ...buys];
  }
}
