/**
 * Una acción que se puede comprar o vender, identificada por su ticker ("META").
 *
 * El enunciado pide una Stock con un método "Current Price" que entrega el
 * último precio disponible. En una app real ese precio llegaría desde un feed de
 * mercado; acá la Stock simplemente recuerda el último precio que recibió
 * (`updatePrice`) y lo devuelve en `currentPrice()`.
 *
 * ¿Por qué el precio vive en la Stock y no en el Portfolio? Porque así todos
 * los portafolios que tienen META ven el mismo precio de mercado, y el
 * Portfolio no necesita saber de dónde vienen los precios.
 */
export class Stock {
  readonly symbol: string;
  private lastPrice: number;

  constructor(symbol: string, price: number) {
    this.symbol = symbol;
    this.lastPrice = Stock.validPrice(symbol, price);
  }

  /** Último precio conocido de una acción. */
  currentPrice(): number {
    return this.lastPrice;
  }

  /** Registra un precio nuevo, por ejemplo cuando el mercado se mueve. */
  updatePrice(price: number): void {
    this.lastPrice = Stock.validPrice(this.symbol, price);
  }

  /**
   * Un precio 0, negativo o NaN haría imposible calcular cuántas acciones
   * comprar (división por cero, órdenes sin sentido). Por eso falla de inmediato
   * y el precio anterior queda intacto.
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
