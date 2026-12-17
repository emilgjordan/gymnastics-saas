# Chalkboard — session log

Append-only, newest first. One dated heading per session, a few lines each: what changed, what was
decided, what's next. Don't rewrite old entries; correct them with a new one.

Entries up to 2026-12-13 were moved here from the product plan's research log.

## 2026-12-17 (2)

- PR #17 (gym time zone) merged. Built restoring an archived group's roster (branch
  `claude/restore-roster`, PR #18, pilot item 5, the last one): archive marks the rows it ends
  (`group_member.archived_at`, migration 0010) and restore brings exactly those athletes back.
- Decided (Emil): mark rows rather than match on leave date (matching also caught kids removed by hand
  that day); no backfill for older archives, since production has no real gym data yet.
- Decided (Emil): a class leaves out kids now in another class of the same program and names them in the
  toast; teams bring everyone back. A same-day restore is an undo (rows reopened, join dates kept); a
  later one adds new rows and keeps the old as history.
- Decided (Emil): "Past members" and an athlete's past classes no longer list current members, and show
  each person or group once; before, anyone who rejoined appeared in both lists.
- Left: restore behaviour has no automated test against a database (the repo has none); checked by hand.
  Next: merge, then the app design refresh.

## 2026-12-17

- Built the gym time zone setting (branch `claude/gym-timezone`, PR #17, pilot item 4): `gym.time_zone`
  (migration 0009), set in Settings or prefilled at onboarding; "Today" and next-meeting order use the
  gym's zone instead of the viewer's device.
- Decided: existing gyms get null (falls back to device time) rather than a guessed backfill.
- Decided (Emil): roster join/leave dates use the gym's date too; they were Postgres `current_date`,
  the server's UTC day, so a west-coast removal after ~4pm was dated tomorrow.
- Learned: the local Postgres lacks 18 older zone names that browsers report (e.g. `Asia/Calcutta` for
  India), so the gym's date is computed in JS and Postgres only stores a plain date.
- Next: PR review and merge; then pilot item 5 (restoring an archived group's roster).

## 2026-12-16 (3)

- PR #15 (parent and athlete logins) merged.
- Decided (Emil): refresh the app's design to match the landing page right after the last two pilot
  checklist items, before invite emails and the big features, so new screens are built in the new style.
  Foundations first (shared classes, sidebar, headers), then key screens one at a time, family view first.

## 2026-12-16 (2)

- PR #14 (roster import) merged. Built parent and athlete logins (branch `claude/parent-login`):
  `athlete.user_id` became the `athlete_login` table (migration 0008), so an athlete can have several
  logins; every athlete invite is for a parent or for the athlete themselves.
- Decided (Emil): parents confirm "parent or legal guardian, 18+"; athlete logins only at 13+, by birth
  year plus a "When were you born?" step before any sign-up that stores nothing for under-13s; coaches can
  be parents on the same account; owners see and remove logins, coaches see a count; old links migrated as
  unconfirmed parent links (demo data only).
- Decided to keep the athlete's own login rather than ship parent-only: athletes (including competitive)
  were the original audience, and the lawyer review is needed anyway. Questions for the lawyer are in
  STATE.md's open questions and the product plan.
- Family view now speaks to parents ("Harper's progress", "My family") and greets athletes by name.
- Left for later: an age check on `/signup` itself; parent contacts from imports.

## 2026-12-16

- Built roster import from iClassPro / Jackrabbit CSV (branch `claude/roster-import`, PR #14, in review):
  column guessing, row-by-row preview, all-or-nothing import into an optional level and class/team.
- Decided: parse in the browser and send only names, birth years and an optional student id; save only
  names and birth years; no migration. Duplicates match on name + birth year; existing athletes are never
  moved to another level.
- Learned: iClassPro's Custom Student List gives one row per student with "LAST, FIRST" names and classes
  joined in one cell; Jackrabbit's grids export to Excel only, and some of its exports have one row per class.
- Paste-names on the Athletes and class pages now share `createAthletes()` with import; added vitest (91 tests).
- Next: merge PR #14; open questions on `.xlsx`, storing student ids, class mapping and parent contacts.

## 2026-12-15

- Set up the context system: `docs/STATE.md` (working notes), this log, slimmer `CLAUDE.md`, and the
  `/wrapup` skill that updates both plus the product plan doc.
- Added a SessionStart hook that fast-forwards local main; `/wrapup` now also commits, pushes and opens
  or updates the PR, marking unmerged work "in review" in STATE.md and the product doc.
- Product doc: research log rows moved here; its "Context for Claude" line now points to STATE.md and LOG.md.
- Opened as PR #13. Next: merge it, then the pilot checklist (roster import first; the landing page promises it).

## 2026-12-13 — team decision

- Replaced FIG's copied element descriptions with Chalkboard's own (PR #11, live Dec 13); 26 descriptions
  are flagged in the PR for a gymnast to check.
- FIG permission email sent Dec 12, no reply yet. Still to do: link FIG's rules page in the library credit.
- Added Vercel Web Analytics (PR #12).

## 2026-12-11 — team decision

- New landing page shipped (PR #10), copy rebuilt around the product plan for gym owners, families and
  older athletes. Its setup steps promise roster import, so import should ship soon.
- Added an open question: more than one login per athlete.

## 2026-12-06 — team decision

- Renamed the app and its emails to Chalkboard ahead of trademark clearance (PR #9).
- Forgot password with Resend email shipped (PR #8). The site moved to www.chalkboardgym.com.

## 2026-12-06 — name research + team decision

- Renaming to Chalkboard pending trademark clearance; Salto conflicts with Salto Systems' US software marks.
- Bought chalkboardgym.com; noreply@ (Resend) and support@ (Cloudflare forwarding) are working.

## 2026-12-06 — team decision

- Classes and groups shipped Dec 4 (PRs #6 and #7). Videos still wait for history to prove itself with
  real gyms.
- Next app work: the pilot-readiness list in the roadmap. FIG permission email drafted.

## 2026-12-04 — team decision

- The platform is named Salto. History timeline shipped Dec 2; the old per-skill note column is removed.
- Classes go before videos; the classes design (programs, levels, groups) was decided and confirmed by a
  gymnast cofounder.

## 2026-12-01 — desk research + gymnasts

- FIG Code is free; USAG compulsory materials are paid. Compulsories are USAG's, not FIG's.
- Decided order: history timeline, videos, classes, schedules, routines.
- Notes: no staff-only notes; authors edit or delete their own, owners can delete any.
