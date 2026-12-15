# Chalkboard

Gymnastics skill-tracking SaaS: SvelteKit, Postgres + Drizzle, Better Auth.

## Start of every session

Read [docs/STATE.md](docs/STATE.md): current state, architecture, decisions and what's next.

Read [docs/LOG.md](docs/LOG.md) only when you need history (why something is the way it is, when it changed).

## Product plan

The team's shared plan with Owen and Emilio is a Claude Doc:
https://claude.ai/artifact/GJg4LD3B6V6aTV5q3hXpjq

Read it with the Claude Docs tools (never web fetch) when work touches direction, roadmap order,
licensing/privacy, or anything STATE.md doesn't settle. For how things work today the code wins; for where
we're going the doc wins. Don't edit it except through `/wrapup` or when asked.

## End of session

The user runs `/wrapup` to update STATE.md, append to LOG.md and refresh the product plan.
