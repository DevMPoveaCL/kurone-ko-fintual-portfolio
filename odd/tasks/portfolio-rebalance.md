# Feature: portfolio-rebalance

Fintual job-application challenge: a `Portfolio` class with a `rebalance` method, written in TypeScript and tested with Vitest.
Repository: `Kurone-ko-fintualTest`, branch `feat/portfolio-rebalance`.

## Specs

- S1 — "Construct a simple Portfolio class that has a collection of Stocks."
- S2 — "Assume each Stock has a “Current Price” method that receives the last available price."
- S3 — "Also, the Portfolio class has a collection of “allocated” Stocks that represents the distribution of the Stocks the Portfolio is aiming (i.e. 40% META, 60% APPL)"
- S4 — "Provide a portfolio rebalance method to know which Stocks should be sold and which ones should be bought to have a balanced Portfolio based on the portfolio’s allocation."
- S5 — "Add documentation/comments to understand your thinking process and solution"
- S6 — "Important: If you use LLMs that’s ok, but you must share the conversations."
- S7 — Stack and delivery decided by the user: TypeScript + Vitest; own git repository with a feature branch; ODD with this document; the LLM session exported to `docs/llm-conversations/` and linked from the README.

## Tasks

- T1 — S7 — inline — scaffold the TypeScript + Vitest project (package.json, tsconfig, .gitignore) — commit: 1056392
- T2 — S1-S4 — inline, test-first — `Stock`, `Portfolio`, `rebalance()` plus tests — commit: 9c5a998
- T3 — S5 — inline — README that explains the approach, assumptions and trade-offs, plus doc comments in the code — commit: 5daf64d (doc comments in 9c5a998)
- T4 — S6 — inline — export the LLM conversation to `docs/llm-conversations/` and link it from the README — commit: last commit on the branch

## Log

- L1 — User request (verbatim): Postulación de trabajo: https://jobs.lever.co/fintual/02ee9909-4890-45ae-bba0-4039610c4c35 "You’re building a portfolio management module, part of a personal investments and trading app
Construct a simple Portfolio class that has a collection of Stocks. Assume each Stock has a “Current Price” method that receives the last available price. Also, the Portfolio class has a collection of “allocated” Stocks that represents the distribution of the Stocks the Portfolio is aiming (i.e. 40% META, 60% APPL)
Provide a portfolio rebalance method to know which Stocks should be sold and which ones should be bought to have a balanced Portfolio based on the portfolio’s allocation.
Add documentation/comments to understand your thinking process and solution
Important: If you use LLMs that’s ok, but you must share the conversations." Vamos con nuestro mismo workflow de siempre para proyectos nuevos
- L2 — User decisions: TypeScript + Vitest; own `git init` plus a feature branch; ODD with a feature document; export the session into the repository.
- L3 — Incident: the folder had no repository of its own and sat inside the parent repo `E:/Projects/Programacion`. Fixed with `git init -b main`, an empty initial commit, then `feat/portfolio-rebalance`. pnpm is not installed, so the project uses npm.
- L4 — Evidence: RED (missing modules) and then GREEN, with 26 Vitest tests passing and `tsc --noEmit` clean; `npm run example` prints SELL 2 META and BUY 1 AAPL for the 40/60 example. The session export omits the system prompt, hidden reasoning and memory payloads, and redacts emails and user-home paths. The assistant text written before the structured question was not stored in the session file, so the transcript shows the questions and options instead.
