// Runnable walkthrough of the challenge's example: npm run example
import { Portfolio } from "../src/portfolio";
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

console.log(`Total value: ${portfolio.totalValue()}`);
console.table(portfolio.rebalance());

// Prices move, so the same portfolio needs a different plan.
meta.updatePrice(150);
console.log(`\nMETA moves to 150 -> total value: ${portfolio.totalValue()}`);
console.table(portfolio.rebalance());
