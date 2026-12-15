#!/bin/sh
# SessionStart hook: bring local main up to date with origin/main.
# Never touches uncommitted work or the branch you're on (other than main itself, when it's clean).
# Whatever this prints is shown to Claude at the start of the session.

cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
git rev-parse --git-dir >/dev/null 2>&1 || exit 0
git show-ref --verify --quiet refs/heads/main || exit 0

# Fail fast instead of prompting for credentials.
export GIT_TERMINAL_PROMPT=0
export GIT_SSH_COMMAND="${GIT_SSH_COMMAND:-ssh -o BatchMode=yes -o ConnectTimeout=10}"

if ! git fetch --quiet --prune origin 2>/dev/null; then
	echo "sync-main: couldn't reach origin, so local main may be out of date."
	exit 0
fi

branch=$(git symbolic-ref --short -q HEAD)
behind=$(git rev-list --count main..origin/main)
ahead=$(git rev-list --count origin/main..main)

if [ "$ahead" != 0 ]; then
	echo "sync-main: local main has $ahead commit(s) not on origin/main; left it alone. Branch new work from origin/main."
	exit 0
fi

if [ "$behind" = 0 ]; then
	echo "sync-main: main is up to date with origin/main ($(git rev-parse --short main)). Current branch: ${branch:-detached}."
	exit 0
fi

if [ "$branch" = main ]; then
	if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
		echo "sync-main: main is $behind commit(s) behind origin/main, but has uncommitted changes, so it wasn't updated."
	elif git merge --ff-only --quiet origin/main 2>/dev/null; then
		echo "sync-main: fast-forwarded main by $behind commit(s) to $(git rev-parse --short main)."
	else
		echo "sync-main: main is $behind commit(s) behind origin/main and couldn't be fast-forwarded; left it alone."
	fi
else
	# Not on main: update the main ref directly (fast-forward only; refused if main is checked out elsewhere).
	if git fetch --quiet origin main:main 2>/dev/null; then
		echo "sync-main: fast-forwarded main by $behind commit(s) to $(git rev-parse --short main). Current branch ${branch:-detached} was not touched."
	else
		echo "sync-main: main is $behind commit(s) behind origin/main and couldn't be updated from here. Current branch: ${branch:-detached}."
	fi
fi
exit 0
