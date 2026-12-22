// Ejemplo del enunciado, ejecutable con: npm run example
import { Portfolio, type RebalanceOrder } from "../src/portfolio";
import { Stock } from "../src/stock";

const meta = new Stock("META", 100);
const aapl = new Stock("AAPL", 200);

const portfolio = new Portfolio(
  [
    { stock: meta, shares: 10 }, // 1000
    { stock: aapl, shares: 5 }, // 1000
  ],
  [
    { stock: meta, weight: 0.4 },
    { stock: aapl, weight: 0.6 },
  ],
);

/** Redondea solo para mostrar; el plan conserva toda la precisión. */
const show = (orders: RebalanceOrder[]) =>
  console.table(
    orders.map((o) => ({ ...o, shares: Number(o.shares.toFixed(4)), value: Number(o.value.toFixed(2)) })),
  );

console.log(`Valor total: ${portfolio.totalValue()}`);
show(portfolio.rebalance());

// El precio se mueve, así que el mismo portafolio necesita otro plan.
meta.updatePrice(150);
console.log(`\nMETA sube a 150 → valor total: ${portfolio.totalValue()}`);
show(portfolio.rebalance());
