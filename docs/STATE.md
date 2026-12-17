# Chalkboard — working state

Claude's working notes for this repo: what Chalkboard is, how the code is laid out, what's decided and
what's next. Read this at the start of every session. `/wrapup` keeps it current.

- Last updated: 2026-12-17 (main at PR #17; restore-roster PR in review)
- Product plan (shared with Owen and Emilio, source of truth for direction):
  https://claude.ai/artifact/GJg4LD3B6V6aTV5q3hXpjq — read it with the Claude Docs tools, never web fetch.
- History: [LOG.md](LOG.md), newest first. Read it only when you need to know how something came about.

**Precedence.** For how something works today, the code wins. For where we're going, the product plan
wins. This file sits between: if it disagrees with either, fix this file.

**Workflow.** A start hook syncs local `main`; each piece of work gets a `claude/<name>` branch; the user
runs `/wrapup` before merging (updates this file and LOG.md, pushes, opens the PR, refreshes the product
plan) and merges on GitHub.

## What Chalkboard is

A web app a whole gym subscribes to so coaches track each athlete's skills, and athletes and parents see
that progress from home. Competitive teams and recreational classes both; rec is a priority (most kids,
parents most want to see progress).

- **Who pays:** the gym, one subscription. Parents and athletes use it free.
- **Users:** owner/head coach (curriculum, groups, show parents value), coach (fast skill updates on the
  floor), families: each parent/guardian and each athlete 13+ has their own read-only login (athletes,
  including competitive ones, were the original audience; parents came after).
- **Positioning:** the progress-and-parents layer, not gym management. Enrollment, billing, capacity,
  waitlists and attendance stay in iClassPro / Jackrabbit etc. Roster import from them is planned.
- **Market:** US gyms first, USA Gymnastics level names (Levels 1–10, Xcel) plus rec levels. Levels are
  free text per gym, so other countries stay possible.

## Stack and deploy

- SvelteKit (Svelte 5 runes), Postgres + Drizzle, Better Auth, Resend for email.
- Adapter is picked in `svelte.config.js`: `adapter-vercel` when `VERCEL=1`, `adapter-node` otherwise
  (Docker / `npm start`).
- Production: Vercel, www.chalkboardgym.com (apex redirects). `scripts/vercel-build.sh` runs
  `scripts/migrate.js` (applies `drizzle/` migrations) on every deploy, seeds the demo gym if
  `SEED_DEMO=true`, then builds. Vercel Web Analytics in `src/routes/+layout.ts` (PR #12).
- Local: `npm run db:start` (docker compose Postgres), `npm run db:migrate`, `npm run db:seed`, `npm run dev`.
  Checks: `npm run check`, `npm run lint`, `npm test` (vitest; tests sit next to the code as `*.test.ts`).
- New migrations: edit `src/lib/server/db/schema.ts`, then `npm run db:generate`. Latest is
  `0010_group_member_archived_at.sql`.

## Code map

| Where                                                               | What                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/server/db/schema.ts`                                       | Tables: gym, member, program, level, apparatus, skill, athlete, athleteLogin, athleteLevel, group, groupMeeting, groupMember, groupCoach, athleteSkill, skillLog, invite. Auth tables in `auth.schema.ts` (generated: `npm run auth:schema`)                        |
| `src/lib/server/*.ts`                                               | Domain modules: gyms, athletes (`createAthletes` makes every athlete), groups, rosterImport, history (+ historyPages, historyRoutes), family (all `athlete_login` access), invites + inviteAge, guards, email, auth, seedCurriculum, template, levelLabel, activity |
| `src/lib/age.ts`                                                    | Age rules for athlete logins: birth-year rule, exact age, UTC-12 "today"                                                                                                                                                                                            |
| `src/lib/schedule.ts`                                               | Meeting times and the gym's clock: "Today", next meeting, `localDate` (gym's date), `isTimeZone`. Tests run with device and gym in different zones                                                                                                                  |
| `src/lib/import/`                                                   | Roster import, client-safe: CSV reading (encodings, delimiters), column guessing, row reading, duplicate matching; fixtures shaped like iClassPro and Jackrabbit exports                                                                                            |
| `src/lib/server/cop/`                                               | FIG skill library: `cop-2025-2028.json` (1,301 MAG/WAG elements) + loader                                                                                                                                                                                           |
| `scripts/cop/`                                                      | Python extraction from the FIG Code of Points PDFs (PDFs and intermediate JSON are gitignored). See its README                                                                                                                                                      |
| `src/routes/(auth)`                                                 | login, signup, forgot/reset password                                                                                                                                                                                                                                |
| `src/routes/g/[gymId]/(staff)`                                      | athletes (+ skill drawer/page, history), classes, teams, curriculum, library; `(owner)` settings, staff and athletes/import                                                                                                                                         |
| `src/routes/g/[gymId]/me`                                           | Family view (read-only): parents, athletes 13+, and staff who are parents; per-skill and per-athlete history                                                                                                                                                        |
| `src/routes/onboarding`, `invite/[token]`, `app`                    | Gym creation with starter programs, invite links, post-login redirect                                                                                                                                                                                               |
| `.claude/settings.json`, `.claude/hooks/`, `.claude/skills/wrapup/` | SessionStart hook that fast-forwards local main; the `/wrapup` end-of-session skill                                                                                                                                                                                 |
| `.claude/landing-mockup/`                                           | Design mockup for the landing page (untracked, reference only)                                                                                                                                                                                                      |

## Domain model (decided)

- **Program** = one ladder of levels (Rec, Tumbling, USAG Levels, Xcel). A gym with one program never sees
  the word "program".
- **Level** = the skill checklist a child masters before moving up. USAG and gym-made rec levels are the
  same kind of thing. Class level and skill level are the same record (unlike iClassPro).
- A child's level is stored **per program** (`athleteLevel`).
- **Group** = team or class, one underlying type, separate Teams and Classes pages. Athletes can be in
  several. A class has a level (default skill grid); a team's level is optional. Mismatch is shown.
- Groups have weekly meetings (weekday, start, length; several per week allowed), optional age range, and
  roster history via join/leave dates. No sessions/terms; old classes are archived, kids bulk-moved.
- **Archive and restore:** archiving ends every current membership and marks those rows with the group's
  own archive time (`group_member.archived_at`), so restore brings back exactly that roster, not kids
  removed by hand the same day. Restored the same gym day (an undo), the rows are reopened and history
  shows no leave; restored later, kids rejoin as new memberships and the old rows stay as history. A
  class leaves out kids now in another active class of the same program (one class per program, as when
  moving up) and names them; teams bring everyone back. "Past members" and an athlete's past classes
  list only people/groups not current, once each, latest stint.
- **Gym time zone** (`gym.time_zone`, IANA name): meeting times are the gym's local times, and the gym's
  zone decides "Today" and next-meeting order for everyone, whatever their device's zone (worked out in
  the browser). Roster join/leave dates are the gym's date too, computed in JS (`gymToday`), not with
  Postgres `at time zone`: some Postgres builds lack older names browsers report (`Asia/Calcutta`).
  Owners set it in Settings (searchable list, device zone suggested); onboarding prefills the browser's.
  Gyms made before it have none and fall back to device time (and the database's UTC day for rosters).
- Moving up sets the next level in that program, then offers a class at that level.
- **Skill status** per athlete per skill: not started / working / mastered, with mastered date.
- **skillLog** holds every status change and note as a dated entry (history timeline).
- **Notes:** no staff-only notes; every note is visible to the athlete/parent. Authors edit or delete their
  own at any time; owners delete any but can't edit others'. Edited notes are labelled. Status changes are
  never editable; fix a wrong one by changing it again.
- Starter programs at onboarding: Recreational, Preschool, USAG Levels 1–5, Xcel (names and generic skills
  only, no USAG routine content).
- **Family logins** (`athlete_login`): several logins per athlete (two parents, the athlete's own),
  one login per several athletes (siblings); everyone linked sees the same read-only view. Each link is
  `guardian` or `self` and records who confirmed what and when. Coaches/owners can be a parent too: one
  account, staff role kept, plus a "My family" link.
- **Athlete invites** say who they're for. Parent: the person ticks "I'm <athlete>'s parent or legal
  guardian and I'm 18 or older". Athlete themselves: birth year ≤ Y-14 allowed, ≥ Y-12 parent only, Y-13
  or none needs staff to tick "13 or older"; the invite page asks "When were you born?" before any
  sign-up, computes the exact age and never stores the date. Under 13: no account, nothing stored, only
  the invite is marked refused, and no new self link for that athlete until an owner clears it.
  Owners see and remove logins (name, email, parent/athlete); coaches see a count. Several open invites
  per athlete; each works once.
- App name is one constant, `APP_NAME` (renamed Salto → Chalkboard Dec 6, before trademark clearance).
- **Roster import** (owner only): the CSV is parsed in the browser; only names, birth years and an optional
  student id are sent, and only names and birth years are saved (no parent contacts, no full birth dates).
  Duplicates match on name + birth year (case, accents, "Last, First" ignored); a name matching two athletes
  is a problem row. One transaction with a per-gym advisory lock; a stale preview writes nothing. Existing
  athletes are only added to the chosen class/team, never moved to another level. Limits: 5 MB, 2,000 rows.

## Known limits

- Each skill belongs to exactly one level; the same skill in two levels is two records.
- Gyms created before the time zone setting have none until an owner sets it: "Today" then follows each
  viewer's device, and roster dates the server's UTC day. A zone, once set, can be changed but not cleared.
- Archive/restore behaviour is tested only through SQL shape and pure helpers (no test database); it was
  checked by hand against a scratch Postgres.
- Only email sent is password reset; invites are links passed by hand.
- Import reads CSV only; Jackrabbit gyms must save their Excel export as CSV. One class/level per import
  (class names in the file are ignored). Re-import matching relies on name + birth year (no student id stored).
- `/signup` has no age check (owners use it to create gyms); only the invite path is gated. A child who
  signs up directly gets no gym or data. Deferred to a later change.
- The parent confirmation is a self-declared tick box, not verified consent (see Open questions).

## Roadmap (from the product plan)

Shipped: history timeline (Dec 2), classes and groups (Dec 4, PRs #6–7), forgot password (PR #8), rename
(PR #9), landing page (PR #10), own skill descriptions (PR #11), web analytics (PR #12), context system and `/wrapup` (PR #13),
roster import (PR #14), parent and athlete logins (PR #15), gym time zone (PR #17).

**Next — before the first pilot gym** (decided Dec 6), so a gym can run for weeks without us:

1. ~~Email sending and forgot password~~ (done, PR #8)
2. ~~Roster import from enrollment-software CSV (iClassPro, Jackrabbit)~~ (done, PR #14)
3. ~~Parent and athlete logins: several per athlete, parent confirmation, age check for athletes~~ (done, PR #15)
4. ~~Gym time zone setting, used for "Today" in My classes and roster join/leave dates~~ (done, PR #17)
5. Restoring an archived class/team brings its last roster back (in review)

**After the pilot list** (decided Dec 16):

1. **App design refresh** to match the landing page (the app looks bland next to it). First a foundations
   PR: the landing page's colours, fonts, spacing and corners in the shared classes (`card`, `btn-*`,
   `input`, `page-title`, `muted`…) plus the sidebar and page headers; reference in
   `.claude/landing-mockup/`. Then key screens one at a time: family view first (what parents and
   athletes see), athlete page, coach dashboard; other screens when next touched. Done before the
   features below so they're built in the new style.
2. Emailing invite links (needs the parent-contacts decision in Open questions).

**Then:** video uploads (only once history works well with real coaches/families), daily schedules /
practice plans, routines. Classes came before schedules because schedules attach to groups.

## Constraints

- **FIG library:** facts (element numbers, values, named-skill names) are low risk. Descriptions are our
  own since PR #11; the extraction script no longer writes FIG text. Still to do before charging: link
  FIG's rules page from the library credit; get FIG's answer on permission (emailed Dec 12, no reply as of
  Dec 13). FIG's old wording remains in git history and in skill names gyms added before Dec 13.
- **USAG compulsories:** text, video and music are sold by USAG. Never ship them without a license; gyms
  that own the book can build their own routine templates.
- **Minors:** video needs gym-level consent + per-athlete opt-out, staff-and-own-login access only,
  short-lived signed links (S3/R2, never public URLs), a retention rule. Design it in from the start.
  Under-13s never hold accounts: families get parent logins, athletes their own only at 13+ (COPPA).
- Not legal advice; get a lawyer's view before charging gyms. Trademark clearance on CHALKBOARD (classes 9
  and 42) is still to do.

## Open questions

- Roster import follow-ups (PR #14): accept `.xlsx` directly? store the enrollment software's student id?
  map class names in the file to Chalkboard classes? download problem rows as CSV (needs formula escaping)?
  Header names come from help docs, not real exports: check against an anonymised pilot-gym export.
- Parent contacts: every export has guardian names, emails and phones. What notice/consent does a gym need
  before we store them and email parents? Not decided with the parent-login work; still open.
- For the lawyer (before charging gyms), from the parent/athlete login work: (1) is a self-declared
  parent tick box (18+) enough for under-13s, or must the gym's own relationship with the family count as
  the consent? (2) is the date-of-birth step, asked before any account and storing nothing for under-13s,
  acceptable as built? (3) do 13–17 accounts need anything extra (some US states have teen rules)?
  (4) is staff confirming "13 or older" for a borderline birth year acceptable?

- Where daily schedules fall relative to the pilot list.
- Gym-facing questions (pricing, filming habits, what rec parents want, staff-only notes, consent policy,
  men's levels) live in the product plan's "Open questions for gyms".
