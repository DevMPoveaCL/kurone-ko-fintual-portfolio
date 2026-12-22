# Kurone-ko Fintual Portfolio

A `Portfolio` class that tells you **which stocks to sell and which to buy** so its holdings match a target allocation (for example 40% META, 60% AAPL).

Written in TypeScript and tested with Vitest, as a solution to the Fintual technical challenge.

```bash
npm install
npm test           # behavior, edge cases and validation
npm run typecheck  # strict TypeScript
npm run example    # prints the rebalance plan for the 40/60 example
```

## The idea in one sentence

A portfolio is balanced when **each stock is worth `weight × total value`**. Rebalancing means computing how far each stock is from that target and turning the difference into a trade.

## How it works

For each stock that is held **or** targeted:

| Step | Formula | 40% META / 60% AAPL, holding 10 META @100 and 5 AAPL @200 |
| --- | --- | --- |
| Total value | `Σ shares × currentPrice()` | 1000 + 1000 = **2000** |
| Target value | `weight × total` | META 800, AAPL 1200 |
| Difference | `target − current` | META −200, AAPL +200 |
| Order | sign → SELL/BUY, `abs(diff) / price` → shares | **SELL 2 META**, **BUY 1 AAPL** |

```ts
const meta = new Stock("META", 100);
const aapl = new Stock("AAPL", 200);

const portfolio = new Portfolio(
  [{ stock: meta, shares: 10 }, { stock: aapl, shares: 5 }],
  [{ stock: meta, weight: 0.4 }, { stock: aapl, weight: 0.6 }],
);

portfolio.rebalance();
// [ { symbol: "META", action: "SELL", shares: 2, value: 200 },
//   { symbol: "AAPL", action: "BUY",  shares: 1, value: 200 } ]
```

The money from the sells equals the money needed for the buys, so the plan neither needs extra cash nor leaves any over.

## Design decisions

<details>
<summary><strong>Why balance by value and not by shares</strong></summary>

"40% META" means 40% of the money, not 40% of the share count. One AAPL share and one META share have different prices, so counting shares would give the wrong distribution.
</details>

<details>
<summary><strong>Why <code>Stock</code> owns its price</strong></summary>

The challenge describes a `Stock` with a "Current Price" method. Keeping the last price inside `Stock` (`currentPrice()`, `updatePrice()`) means the portfolio never needs to know where prices come from. Every portfolio that holds the same stock sees the same market price. `rebalance()` reads prices when it runs, so the plan always uses the latest price (there is a test for this).
</details>

<details>
<summary><strong>Why <code>rebalance()</code> only proposes orders</strong></summary>

The challenge asks to *know* what to buy and sell. Executing trades is a different responsibility: broker calls, partial fills, fees and settlement. `rebalance()` is a pure query that leaves the holdings untouched, so it is safe to call as often as you like (also covered by a test).
</details>

<details>
<summary><strong>Edge cases and how they are handled</strong></summary>

| Situation | Behavior |
| --- | --- |
| Held stock not in the allocation | Target is 0%, so every share is sold |
| Allocated stock not held yet | Bought from scratch |
| Portfolio already balanced | Empty list |
| Empty portfolio (total value 0) | Empty list, because there is no money to distribute |
| Two different `Stock` objects with the same symbol | Rejected, because each could carry its own price |
| Weights that do not add up to 100% | Rejected when the portfolio is built |
| Weight outside 0..1, negative or non-finite shares or prices, duplicate symbols | Rejected with a descriptive error |
| Floating point noise (`0.1 + 0.2 + 0.7`) | Compared with a `1e-9` tolerance |

The plan is cash-neutral (tested): the money sold equals the money bought. Sells are listed before buys, because in practice the sells free the cash the buys need.
</details>

## Assumptions

- **Fractional shares are allowed.** Fintual-style apps buy fractions, and that keeps the math exact. With whole shares only, you would round the share counts and keep the leftover as cash, which deserves its own rule.
- **Weights are fractions** (`0.4` = 40%) and must add up to 1.
- **Prices are in one currency.** There is no FX conversion.
- **Plain `number`s are used for money.** For a production ledger I would use integer cents or a decimal library. For a rebalance *proposal* a `1e-9` tolerance is enough and keeps the code readable.

## Project structure

```
src/stock.ts          Stock: symbol + last available price
src/portfolio.ts      Portfolio: holdings, allocation, totalValue(), rebalance()
test/portfolio.test.ts Behavior, edge cases and validation errors
examples/rebalance.ts Runnable walkthrough of the challenge example
odd/tasks/            Work tracking: specs quoted from the challenge, tasks and log
docs/llm-conversations/ The full LLM conversation used to build this
```

## How this was built (and the LLM conversation)

I build with an AI-native workflow: I direct a coding agent with requirements, decisions and acceptance criteria, and I validate the result with tests. The challenge allows LLMs as long as the conversations are shared, so the complete session is in [`docs/llm-conversations/`](docs/llm-conversations/). The transcript was produced from the raw agent session with [`export.mjs`](docs/llm-conversations/export.mjs). It keeps the prompts, replies, decisions and every tool call, and it leaves out the system prompt and the memory payloads, which hold unrelated personal data.

The work followed this order:

1. Quote the challenge verbatim as specs (`odd/tasks/portfolio-rebalance.md`).
2. Write failing tests first (RED), then the implementation (GREEN).
3. Document the reasoning in the code and in this README.
