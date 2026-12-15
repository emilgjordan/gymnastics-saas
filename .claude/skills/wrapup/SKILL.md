---
name: wrapup
description: End-of-session wrap-up. Updates docs/STATE.md, appends to docs/LOG.md, and refreshes the Chalkboard product plan Claude Doc with where we are, what's left and open questions.
disable-model-invocation: true
---

# /wrapup

Close out this session in three steps, in order. Work from what actually happened in this session and
what's on disk and in git, not from memory of earlier sessions. Skip nothing silently: if a step has
nothing to change, say so in the final report.

## 0. Gather

- `git status`, `git log --oneline -15`, and `git log origin/main --oneline -5` (fetch first) to see what
  landed, what's on this branch, and what's uncommitted or unpushed.
- Re-read `docs/STATE.md` and the top of `docs/LOG.md`.
- Recall this session: what was built or changed, what was decided (and by whom), what was learned, what
  was left unfinished, what new questions came up.

## 1. Update docs/STATE.md

Edit in place so it describes the repo **as it is now** — it's a snapshot, not a history.

- Bump "Last updated" to today's date and the latest merged PR on main.
- Update every section the session touched: stack/deploy, code map, domain model, known limits, roadmap
  (mark shipped items, reorder if the plan changed), constraints, open questions.
- Remove things that are no longer true. Don't add narrative ("this session we…"); that goes in LOG.md.
- Keep it scannable and roughly the same length. If a section grows a lot, tighten it.

## 2. Append to docs/LOG.md

Add one new entry at the top (below the intro paragraph), newest first:

```markdown
## YYYY-MM-DD

- What changed (with PR numbers / branches), 1–2 lines.
- What was decided and why, if anything.
- What's next or left hanging.
```

3–6 bullets. Never edit or delete older entries; if one was wrong, say so in the new entry. If there's
already an entry for today from an earlier session, add a new heading `## YYYY-MM-DD (2)` rather than
editing it.

## 3. Update the Chalkboard product plan (Claude Doc)

The shared status page for Emil, Owen and Emilio:
https://claude.ai/artifact/GJg4LD3B6V6aTV5q3hXpjq — use the Claude Docs tools (load `guide` topic.index
first if no guide text is loaded), never web fetch.

1. Read the doc fresh (outline, then the sections you'll touch). Owen and Emilio edit it too: their
   wording and decisions win over yours. Never overwrite a block someone else changed since your read;
   if a guard fails, re-read and work around their edit.
2. Edit the existing sections in place — don't add a session-log section to the doc (history lives in
   `docs/LOG.md`):
   - **Byline date** → today.
   - **Where we are:** the "Where the app is today" table and its "Known limits" list — add or update
     rows for what shipped (with PR number and date), drop limits that are gone.
   - **What's left:** the "Roadmap" section — tick off or remove shipped items, note anything reordered
     and why, keep the pilot checklist current.
   - **Open questions:** add new questions that came up, mark answered ones with the answer (gym-facing
     questions go in "Open questions for gyms"; product/engineering ones next to the roadmap item they
     affect).
   - Feature plans / constraints sections only if a decision this session changed them.
3. Write for the cofounders, not for Claude: plain language, no file paths or code identifiers unless
   they help, short sentences. The doc's readers never saw this session.
4. Save edits directly (the user invoked this), not as suggestions — unless the user is in Suggesting
   mode or asks for suggestions.
5. Don't change sections the session didn't touch, and don't put anything there that wasn't decided or
   learned (a proposal stays labelled as proposed).

## 4. Report

Reply with a short summary: what changed in STATE.md, the LOG.md entry you added, and what you changed
in the doc (section by section, one line each), plus anything you skipped and why. Don't commit or push
unless the user asks; mention if `docs/` changes are uncommitted.
