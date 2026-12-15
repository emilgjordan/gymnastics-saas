---
name: wrapup
description: End-of-session wrap-up. Updates docs/STATE.md and docs/LOG.md, commits and pushes the branch, opens or updates its PR, and refreshes the Chalkboard product plan Claude Doc with where we are, what's left and open questions.
disable-model-invocation: true
---

# /wrapup

Finish this session's work in order: gather, notes, ship the branch, product doc, report. Work from what
actually happened in this session and what's in git and on GitHub, not from memory of earlier sessions.
Skip nothing silently: if a step has nothing to do, say so in the report.

## 0. Gather

- `git fetch --prune origin`, then `git status`, `git log --oneline origin/main..HEAD`, and
  `git log --oneline -10 origin/main`.
- This branch's PR, if any: `gh pr view --json number,state,url,title` (no PR → none yet).
- Recently merged PRs: `gh pr list --state merged --limit 10 --json number,title,mergedAt`. Any PR that
  STATE.md or the product doc still marks "in review" but has merged now counts as shipped.
- Re-read `docs/STATE.md` and the top of `docs/LOG.md`.
- Recall this session: what was built or changed, what was decided (and by whom), what was learned, what
  was left unfinished, what new questions came up.

Decide where the notes go:

- **On a feature branch whose PR is open, or that has no PR yet** → this branch.
- **On a branch whose PR already merged, or on main** → create `claude/wrapup-YYYY-MM-DD` from
  `origin/main` (carry over any uncommitted docs edits; if there's uncommitted code, stop and ask).
- **Session made no code or docs changes and nothing merged since the last wrapup** → skip steps 1–3,
  only touch the product doc if something was decided or learned.

## 1. Update docs/STATE.md

Edit in place so it describes the repo **as it will be once this branch merges** — a snapshot, not a
history.

- "Last updated": today's date, the latest merged PR on main, and this branch's PR if any (e.g. "main at
  PR #12; PR #13 in review").
- Update every section the session touched: stack/deploy, code map, domain model, known limits, roadmap,
  constraints, open questions. Remove what's no longer true.
- Roadmap: work in this branch is marked "(in review, PR #N)" — or "(in review)" before the PR exists, and
  filled in after step 3. Items whose PR has merged move to Shipped with the PR number.
- No narrative ("this session we…"); that goes in LOG.md. Keep it scannable, roughly the same length.

## 2. Append to docs/LOG.md

Add one entry at the top (below the intro paragraph), newest first:

```markdown
## YYYY-MM-DD

- What changed (branch / PR number), 1–2 lines.
- What was decided and why, if anything.
- What's next or left hanging.
```

3–6 bullets. Never edit or delete older entries; correct them in the new entry. If today already has an
entry, add `## YYYY-MM-DD (2)` instead of editing it. If another branch's entry conflicts at the top when
merging, keep both, newest first.

## 3. Ship the branch

1. Run `npm run check`. If it fails because of this session's changes, fix it or stop and tell the user
   before pushing; don't push a branch you know is broken.
2. Commit all of the session's changes (code and `docs/`) with a clear message. Never commit `.env*`,
   secrets, or unrelated untracked files (e.g. `.claude/landing-mockup/`, `.claude/launch.json`); list
   anything left uncommitted in the report.
3. `git push -u origin HEAD`.
4. No PR yet → `gh pr create --base main` with a title and a body: summary, notable decisions, how it was
   tested. PR open → it updates with the push; edit its body only if the scope changed.
5. If STATE.md said "(in review)" without a number, fill in the PR number, commit and push again.

Never merge the PR or push to main yourself; the user merges on GitHub.

## 4. Update the Chalkboard product plan (Claude Doc)

The shared status page for Emil, Owen and Emilio:
https://claude.ai/artifact/GJg4LD3B6V6aTV5q3hXpjq — use the Claude Docs tools (load `guide` topic.index
first if no guide text is loaded), never web fetch.

1. Read the doc fresh (outline, then the sections you'll touch). Owen and Emilio edit it too: their
   wording and decisions win over yours. Never overwrite a block someone else changed since your read;
   if a guard fails, re-read and work around their edit.
2. Edit the existing sections in place — no session-log section in the doc (history lives in
   `docs/LOG.md`; the Research log table is only for what we learn from gyms and research):
   - **Byline date** → today.
   - **Where we are:** the "Where the app is today" table and its known limits. Merged work is described
     as shipped, with PR number and date. Work in an open PR is noted as "in review (PR #N)", not as live.
     Drop limits that are gone once their fix has merged.
   - **What's left:** the "Roadmap" section — mark merged items done, mark in-review ones, note anything
     reordered and why, keep the pilot checklist current.
   - **Open questions:** add new ones, record answers on answered ones (gym-facing questions in "Open
     questions for gyms"; product/engineering ones next to the roadmap item they affect).
   - Feature plans / constraints sections only if a decision this session changed them.
3. Write for the cofounders, not for Claude: plain language, no file paths or code identifiers unless they
   help, short sentences. The doc's readers never saw this session.
4. Save edits directly (the user invoked this), not as suggestions — unless the user is in Suggesting mode
   or asks for suggestions.
5. Don't touch sections the session didn't affect, and don't add anything that wasn't decided or learned
   (a proposal stays labelled as proposed).

## 5. Report

A short summary: the PR link and its state, what changed in STATE.md, the LOG.md entry, what changed in
the doc (one line per section), and anything skipped or left uncommitted and why. Remind the user to merge
on GitHub when they're happy; the next session's start hook pulls it into local main.
