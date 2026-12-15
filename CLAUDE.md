# Chalkboard

Gymnastics skill-tracking SaaS: SvelteKit, Postgres + Drizzle, Better Auth.

## Start of every session

1. A SessionStart hook (`.claude/hooks/sync-main.sh`) has already fetched and fast-forwarded local `main`;
   its `sync-main:` line says what it did. If it reports main couldn't be updated, mention it to the user.
2. Read [docs/STATE.md](docs/STATE.md): current state, architecture, decisions and what's next.
3. For new work, create a branch (`claude/<short-name>`) from up-to-date `main`, or from `origin/main` if
   main couldn't be updated. Never commit to main directly.

Read [docs/LOG.md](docs/LOG.md) only when you need history (why something is the way it is, when it changed).

Don't edit STATE.md or LOG.md during normal work; `/wrapup` updates them at the end, so parallel branches
don't collide.

## Product plan

The team's shared plan with Owen and Emilio is a Claude Doc:
https://claude.ai/artifact/GJg4LD3B6V6aTV5q3hXpjq

Read it with the Claude Docs tools (never web fetch) when work touches direction, roadmap order,
licensing/privacy, or anything STATE.md doesn't settle. For how things work today the code wins; for where
we're going the doc wins. Don't edit it except through `/wrapup` or when asked.

## End of session

The user runs `/wrapup` when the work is done, before merging. It updates STATE.md and LOG.md, commits and
pushes the branch, opens or updates the PR, and refreshes the product plan. The user merges on GitHub.
