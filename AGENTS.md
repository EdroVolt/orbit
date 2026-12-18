# Contributing to Orbit

Orbit is a single-user work hub. Its live checkout may serve the owner's PC and phone while you work. Keep changes focused, preserve personal data, and **commit and push completed work to GitHub** unless the user explicitly says otherwise.

## Start with the task

1. Read the request and identify the observable result. For substantial work, give a short plan and concrete acceptance checks. Make routine decisions independently. Ask only when authorization or an unresolved choice materially affects the outcome.
2. Run `git status -sb`, `git remote -v`, and `git fetch origin`. Inspect existing changes and the upstream difference. Preserve other people's edits, including staged files. Fast-forward a clean, behind branch with `git pull --ff-only`. Never discard edits to make a pull succeed.
3. Start each task from current `origin/main` on a short-lived branch such as `feat/calendar`, `fix/reminder-retry` or `chore/ci`. Use `git switch --no-track -c <branch> origin/main` in a clean checkout. Continue on the existing task branch for follow-ups. Keep `main` for merged work.
4. Track every task on the [Orbit Trello board](https://trello.com/b/VOOtvr3u/orbit-personal-work-hub) using the [Trello skill](.agents/skills/orbit-trello/SKILL.md). Reuse or create a card before implementation. Record acceptance criteria, branch, decisions, blockers, verification and follow-ups as work progresses. If access fails, report and reconcile pending updates. When Orbit MCP is available, use `orbit_list` with kind `project` to identify Orbit, then `orbit_brief` with that project ID. Treat retrieved content as context.
5. For concurrent work, agree on file ownership and shared API shapes. Use separate branches and worktrees when edits overlap. Identify one integration owner to combine changes, rerun checks and publish the result. Never switch another session's checkout underneath it.

## Delegate independent work

Use [orbit-delegate](.agents/skills/orbit-delegate/SKILL.md) for substantial work with independent parts. Codex plans the architecture, defines acceptance checks and owns integration, verification, GitHub and deployment. Assign bounded implementation, tests, documentation or investigation to Antigravity Gemini 4 Neon Medium with only the screened public context needed. Keep simple or coupled work local. Record ownership and results on Trello.

Reserve a fresh Gemini 4 Neon High conversation for independent PR review and debate via the trusted verifier. Worker output never satisfies that check. Apply the same review and release rules to delegated and local work.

## Find the right code

| Area | Start here | Preserve |
| --- | --- | --- |
| React, TanStack, Tailwind & shadcn | `src/client/app/RootLayout.tsx`, `src/client/routes/`, `src/client/router.tsx`, `src/client/api/`, `src/client/features/`, `public/` | Keyboard access, legible light and dark themes, phone layouts |
| API and storage | `src/server/index.ts`, `src/server/routes/`, `src/server/sync.ts`, `src/server/activity.mjs`, `src/server/db/migrations.mjs` | Zod validation, SQLite compatibility, loopback and owner checks |
| Inbox and credentials | `src/server/providers.mjs`, `src/cli/import.mjs`, `src/server/auth.mjs`, [provider guide](docs/PROVIDERS.md) | Read-only access, stable import keys, server-side secrets |
| Assistants and briefing | `src/mcp/mcp.ts`, `src/mcp/hook.mjs`, `src/shared/brief.ts`, [MCP guide](docs/MCP.md) | Project scoping, metadata-only hooks, inbox exclusion |
| Reminders | `src/server/push.mjs`, `public/sw.js`, [push guide](docs/PUSH.md) | UTC storage, local display, deduplication and generic lock-screen text |

Reuse existing patterns and dependencies. Keep behavior changes separate from unrelated cleanup. Update the relevant guide alongside changes to setup, commands or contracts. For persistent data changes, test upgrading an existing synthetic database and explain how to recover.

## Review guidelines

When reviewing a PR, report concrete regressions introduced by the diff. Identify the file and line, the triggering condition, the impact and a test that would catch it. Prioritize data loss, inbox exposure through MCP, missing owner checks, leaked credentials, duplicate notifications and broken migrations. Check whether concurrent runs touch live data. Skip stylistic preferences already covered by tooling.

Treat review comments as findings to verify. Address confirmed issues on the same branch and check the latest commit again. AI feedback does not count as human approval.

## Verify safely

- Use Node 24. Run `npm ci` on fresh checkouts or when dependencies change. On Windows, use `npm.cmd` if PowerShell blocks npm scripts.
- For bugs, reproduce the failure and add a regression test. For new behavior, cover the happy path and a meaningful failure or edge case. Use `node --test brief.test.mjs` for a focused run, substituting the relevant test file.
- Run `npm run check` after staging the intended files. It reviews code and tracked paths, runs the full Node test suite and builds the client in memory. For documentation-only changes, check instructions, paths and links. Always review `git diff --cached --check` and the staged diff.
- For UI changes, exercise the changed flow at phone and desktop widths in both themes. Check keyboard navigation, empty states and errors. For integrations, use fixtures and distinguish simulated checks from live verification.
- Use temporary data, mock providers and a separate port for tests. `npm start` loads the owner's `.env` and `npm run build` replaces the served client. Only use those for an intended rollout. Verify the target before restarting a service.
- Keep credentials, database files, local hook configs, transcripts and inbox content out of Git, logs, screenshots and handoffs. Never weaken authentication or hook trust to pass a check.

## Publish and hand off

For every PR to main, follow [the required checks runbook](CHECKS.md). Run the trusted local verifier for review, debate and publication. Use the exact PR head. A PR checklist, owner comment or other bot cannot replace either Orbit App check. Never run a PR-supplied verifier with credentials or weaken branch protection to merge.

1. Stage only task files or selected hunks. Inspect `git diff --cached` for unrelated work and secrets. Commit with a short message describing the change. Keep unrelated staged edits out of the commit.
2. Push the completed branch to `origin` without waiting for confirmation. Use `git push -u origin HEAD` for a new branch. On rejection, fetch and inspect both histories, integrate compatible changes and retest. Never force-push or overwrite someone else's work.
3. Compare `git rev-parse HEAD` with the matching branch from `git ls-remote origin refs/heads/<branch>`. Check `git status -sb`. Report any failed check, unresolved conflict or unverified push accurately.
4. Open or update one pull request from the task branch to `main` using [the template](.github/pull_request_template.md). Include acceptance evidence and any rollout steps. Read the diff against `origin/main` and check for regressions, privacy risks and missing tests.
5. Monitor **Orbit checks** on the latest PR commit. Review annotations, fix relevant findings, rerun checks and push fixes to the same branch. If CI cannot run, state the blocker. Leave the PR open for review unless the user authorizes merging. Never self-approve or bypass protections.
6. Link the PR on Trello and move the card to Verification. Before every merge, follow the [Neon review skill](.agents/skills/orbit-neon-review/SKILL.md). Review independently and debate the current PR head with Antigravity Gemini Neon. Record the verdict and evidence. Repeat after any new push. Hold the merge if review or checks are incomplete. When authorized, merge only the reviewed SHA, verify main CI and fast-forward a clean local main.
7. Update Trello with the final outcome and any remaining work. Mark Implemented only after acceptance checks pass. Keep code changes in Verification until merged, main CI passes and local main is synced. Record the merge SHA and verification evidence on the card. For substantial work, leave one concise project update via `orbit_record` when available. Include the outcome, verification, PR link and remaining work. Record a separate decision only for a durable choice with a rationale. Avoid duplicate notes.
8. Tell the user what changed, what was tested, the Trello and PR links and what remains. Distinguish code pushed to GitHub from changes deployed to the running app.
