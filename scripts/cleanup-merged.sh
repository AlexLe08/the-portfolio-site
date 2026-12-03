#!/usr/bin/env bash
# After a PR merges: lists the local branches and worktrees it left behind,
# and with --apply removes them. A branch qualifies only when its upstream
# is gone (GitHub deletes the remote branch on merge) AND it is merged into
# origin/main. "Merged" alone isn't enough: a new branch with no commits
# yet counts as merged too.
#
# Deletes only safely: `git worktree remove` without --force (refuses
# uncommitted or untracked files; ignored ones like .venv and .logs go with
# the worktree) and `git branch -D` only after the check above has proved
# the branch is in origin/main. Plain -d would compare against HEAD instead
# (the upstream is gone), so a main checkout that hasn't been pulled yet
# made it refuse branches that were already merged. Never
# touches main, the main checkout, or the worktree it runs from; to clean
# up the current one, run scripts/new-worktree.sh and rerun from there.
#
# Detects both merge styles. A merge commit puts the branch's own commits
# in origin/main. A squash merge doesn't: main gets one new commit with
# the branch's whole change, so squashed() compares patch IDs instead (see
# there). A branch with commits added after its squash merge has a
# different change and is kept; so, rarely, is one whose squash commit
# came out different from the branch (a conflict fixed on GitHub, or a
# later PR's edit just beside its lines on main). Delete those by hand.
#
# Usage: scripts/cleanup-merged.sh [--apply]   (default: dry run)
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
apply=0
[[ "${1:-}" == "--apply" ]] && apply=1

git fetch -q --prune origin
# The first entry of `git worktree list` is always the main checkout.
main_checkout="$(git worktree list --porcelain | head -n 1 | sed 's/^worktree //')"
current_branch="$(git rev-parse --abbrev-ref HEAD)"

# True when origin/main has a commit making the same change as the whole
# branch. `git patch-id --stable` hashes a diff with line numbers and
# whitespace ignored, so the branch's diff from where it left main matches
# its squash commit even after other PRs landed in between.
squashed() {
  local base change upstream
  base="$(git merge-base "refs/heads/$1" origin/main)" || return 1
  # The branch's change, as one diff. None (no commits of its own, or
  # commits that cancel out) means nothing to look for.
  change="$(git diff --no-ext-diff --no-color "$base" "refs/heads/$1" \
    | git patch-id --stable | cut -d' ' -f1)"
  [[ -n "$change" ]] || return 1
  # One ID per commit on main since then. Collected before grep runs:
  # grep -q exiting early would fail the pipeline under pipefail.
  upstream="$(git log -p --no-merges --no-ext-diff --no-color "$base..origin/main" \
    | git patch-id --stable | cut -d' ' -f1)"
  grep -qxF "$change" <<<"$upstream"
}

# Sets how (merged | squash-merged) for the messages below.
finished() {
  how=""
  [[ "$1" != "main" ]] \
    && [[ "$(git for-each-ref --format='%(upstream:track)' "refs/heads/$1")" == "[gone]" ]] \
    || return 1
  if git merge-base --is-ancestor "refs/heads/$1" origin/main; then
    how="merged"
  elif squashed "$1"; then
    how="squash-merged"
  else
    return 1
  fi
}

found=0

# Worktrees first: a branch can't be deleted while a worktree has it out.
while IFS=$'\t' read -r path branch; do
  [[ "$path" == "$main_checkout" ]] && continue
  finished "$branch" || continue
  found=1
  if [[ "$path" == "$root" ]]; then
    echo "skip      worktree $path ($branch, $how): this script runs from it"
  elif ((apply)); then
    git worktree remove "$path" && echo "removed   worktree $path ($branch, $how)"
  else
    echo "would remove worktree $path ($branch, $how)"
  fi
done < <(git worktree list --porcelain \
  | awk '/^worktree /{path=substr($0, 10)} /^branch /{print path "\t" substr($0, 19)}')
git worktree prune

while read -r branch; do
  finished "$branch" || continue
  [[ "$branch" == "$current_branch" ]] && continue
  found=1
  if ((apply)); then
    # finished() just matched it to origin/main; see the header.
    git branch -D "$branch"
  else
    echo "would delete branch $branch ($how)"
  fi
done < <(git for-each-ref --format='%(refname:short)' refs/heads)

if ((!found)); then
  echo "nothing to clean up"
elif ((!apply)); then
  echo "dry run; rerun with --apply to delete"
fi
