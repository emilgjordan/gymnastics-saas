# Chalkboard

## Product plan (read first)

The team's living product plan is a Claude Doc:
https://claude.ai/artifact/GJg4LD3B6V6aTV5q3hXpjq

At the start of every session, read that doc with the Claude Docs tools (not web fetch).
It covers what the service is and who it's for, the current roadmap and its order,
feature plans, gymnastics domain notes, licensing/privacy constraints, and open questions.
Follow its roadmap and decisions. If the code and the doc disagree about how something
works today, the code wins; for where we're going, the doc wins. Don't edit the doc unless asked.

## Stack

SvelteKit (adapter-node), Postgres + Drizzle (`src/lib/server/db/schema.ts`), Better Auth.
FIG skill library data and extraction scripts: `src/lib/server/cop/`, `scripts/cop/`.
