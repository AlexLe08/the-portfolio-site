# Status

Where the work in progress stands, so the next agent can pick it up.
The agent that just worked replaces the fields below in every commit
(see "Handoff between agents" in [`AGENTS.md`](../AGENTS.md)); Git keeps
the history. Plans live in [`roadmap.md`](roadmap.md).

- Updated: 2026-12-27 by claude
- Issue: #121 (moved from `agent:free` to `agent:claude`; no branch had
  appeared since Dec 9)
- Branch: `claude/project-thread-cbu8b4`: unit tests for the admin
  session and admin API helpers (`frontend/lib/session.test.ts`,
  `frontend/lib/admin-api.test.ts`), the issue's 13 cases. Tests only, no
  source change. Every case checked with `scripts/mutate.mjs` (18
  mutations, all caught). PR open, waiting on the owner's merge.
- Done: the home page's project list under the character sheet, with a
  timed glide for in-page jumps (#119), and the agent handoff files
  (#120), the last changes on `main`.
- Next: nothing picked. The roadmap's Next up holds unordered
  candidates; the project list's own follow-up is more projects in
  production (data, through the admin), so a stack filter visibly hides
  some.
- Open questions: none
