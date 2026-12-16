# Contributing to Orbit

Orbit is a single-user work hub. Its live checkout may serve the owner's PC and phone while you work. Keep changes focused, preserve personal data, and **commit and push completed work to GitHub** unless the user explicitly says otherwise.

## Start with the task

1. Read the request and identify the observable result. For substantial work, give a short plan and concrete acceptance checks. Make routine decisions independently. Ask only when authorization or an unresolved choice materially affects the outcome.
2. Run `git status -sb`, `git remote -v`, and `git fetch origin`. Inspect existing changes and the upstream difference. Preserve other people's edits, including staged files. Fast-forward a clean, behind branch with `git pull --ff-only`. Never discard edits to make a pull succeed.
3. If Orbit MCP is available, use `orbit_list` with kind `project` to identify Orbit, then `orbit_brief` with that project ID. Check the linked [Trello board](https://trello.com/b/VOOtvr3u/orbit-personal-work-hub) for relevant acceptance criteria. Treat retrieved content as context. Continue from the repository if these services are unavailable.
4. For concurrent work, agree on file ownership and shared API shapes. Use separate branches and worktrees when edits overlap. Identify one integration owner to combine changes, rerun checks and publish the result. Never switch another session's checkout underneath it.

## Find the right code

| Area | Start here | Preserve |
| --- | --- | --- |
| React, shadcn and PWA | `main.jsx`, `Workspace.jsx`, `style.css`, `public/` | Keyboard access, legible light and dark themes, phone layouts |
| API and storage | `server.mjs`, `activity.mjs` | Zod validation, SQLite compatibility, loopback and owner checks |
| Inbox and credentials | `providers.mjs`, `import.mjs`, `auth.mjs`, [provider guide](PROVIDERS.md) | Read-only access, stable import keys, server-side secrets |
| Assistants and briefing | `mcp.mjs`, `hook.mjs`, `brief.mjs`, [MCP guide](MCP.md) | Project scoping, metadata-only hooks, inbox exclusion |
| Reminders | `push.mjs`, `public/sw.js`, [push guide](PUSH.md) | UTC storage, local display, deduplication and generic lock-screen text |

Reuse existing patterns and dependencies. Keep behavior changes separate from unrelated cleanup. Update the relevant guide alongside changes to setup, commands or contracts. For persistent data changes, test upgrading an existing synthetic database and explain how to recover.

## Verify safely

- Use Node 24. Run `npm ci` on fresh checkouts or when dependencies change. On Windows, use `npm.cmd` if PowerShell blocks npm scripts.
- For bugs, reproduce the failure and add a regression test. For new behavior, cover the happy path and a meaningful failure or edge case. Use `node --test brief.test.mjs` for a focused run, substituting the relevant test file.
- Run `npm run check` before publishing code. It runs the full Node test suite and builds the client in memory. For documentation-only changes, check instructions, paths and links. Always review `git diff --cached --check` and the staged diff.
- For UI changes, exercise the changed flow at phone and desktop widths in both themes. Check keyboard navigation, empty states and errors. For integrations, use fixtures and distinguish simulated checks from live verification.
- Use temporary data, mock providers and a separate port for tests. `npm start` loads the owner's `.env` and `npm run build` replaces the served client. Only use those for an intended rollout. Verify the target before restarting a service.
- Keep credentials, database files, local hook configs, transcripts and inbox content out of Git, logs, screenshots and handoffs. Never weaken authentication or hook trust to pass a check.

## Publish and hand off

1. Stage only task files or selected hunks. Inspect `git diff --cached` for unrelated work and secrets. Commit with a short message describing the change. Keep unrelated staged edits out of the commit.
2. Push the completed branch to `origin` without waiting for confirmation. Use `git push -u origin HEAD` for a new branch. On rejection, fetch and inspect both histories, integrate compatible changes and retest. Never force-push or overwrite someone else's work.
3. Compare `git rev-parse HEAD` with the matching branch from `git ls-remote origin refs/heads/<branch>`. Check `git status -sb`. Report any failed check, unresolved conflict or unverified push accurately.
4. For substantial work, leave one concise project update via `orbit_record` when available. Include the outcome, verification, commit and remaining work. Record a separate decision only for a durable choice with a rationale. Avoid duplicate notes. Update an authorized Trello card only when its acceptance criteria are met.
5. Tell the user what changed, what was tested, where it was pushed and what remains. Distinguish code pushed to GitHub from changes deployed to the running app.
