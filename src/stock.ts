/**
 * A tradable asset identified by its ticker symbol.
 *
 * The challenge says: "Assume each Stock has a 'Current Price' method that
 * receives the last available price". In a real app that price would come from
 * a market data feed; here the Stock simply remembers the last price it was
 * given (`updatePrice`) and returns it from `currentPrice()`.
 *
 * Keeping the price inside the Stock (instead of inside the Portfolio) means
 * every Portfolio that holds the same Stock sees the same market price, and the
 * Portfolio never has to know where prices come from.
 */
export class Stock {
  readonly symbol: string;
  private lastPrice: number;

  constructor(symbol: string, price: number) {
    this.symbol = symbol;
    this.lastPrice = Stock.validPrice(symbol, price);
  }

  /** Last available market price for one share. */
  currentPrice(): number {
    return this.lastPrice;
  }

  /** Records a new market price, e.g. when the market data feed ticks. */
  updatePrice(price: number): void {
    this.lastPrice = Stock.validPrice(this.symbol, price);
  }

  /**
   * A zero, negative or non-finite price would make "how many shares do I
   * need?" meaningless (division by zero, NaN orders), so it fails fast.
   */
  private static validPrice(symbol: string, price: number): number {
    if (!Number.isFinite(price) || price <= 0) {
      throw new RangeError(
        `Invalid price for ${symbol}: ${price}. Prices must be positive finite numbers.`,
      );
    }
    return price;
  }
}
