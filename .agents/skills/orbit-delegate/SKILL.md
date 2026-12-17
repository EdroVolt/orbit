---
name: orbit-delegate
description: Split Orbit implementation, tests, documentation or investigation between Codex and Antigravity Gemini 4 Neon. Use when planning independent work or conserving context. Use orbit-neon-review separately for the merge gate.
---

# Delegate a focused task

Codex owns the plan, privacy checks, interface contracts, integration, tests and release. Follow [AGENTS.md](../../../AGENTS.md) and [orbit-trello](../orbit-trello/SKILL.md). Record the card, base commit, branch, owners and acceptance checks. Reuse existing authorization within its scope.

Assign self-contained changes to Gemini 4 Neon Medium. Run independent tasks concurrently only with disjoint ownership. Keep tiny edits and tightly coupled decisions local. Never delegate secrets, live access, Git operations, deployment or gate publication. Keep the public patch and any synthetic fixtures separate from owner data.

## Send the minimum context

Confirm the model ID with `agy models`. Use `gemini-4-neon-medium` for workers. Inspect the relevant public source at the pinned base. Open a fresh session for each worker.

For text proposals use a verified text-only session with file, command, network and MCP tools disabled. For CLI assignments verify the effective permissions first, including inherited defaults. Require a restrictive deny policy and OS isolation from the owner profile, credentials, running services and checkout. Allow only the model connection and the disposable workspace. A prompt, an empty directory, plan mode or terminal restrictions alone cannot enforce this boundary. If isolation is unavailable, keep the assignment local. Never bypass tool approval.

Send a small screened excerpt as input, outside the command line. Avoid whole-repo dumps and classify any private data before dispatch. Request full replacement code for the relevant function and one deterministic test. Inspect the result before applying it. Dispose of only the isolated workspace you created. For direct edits use separate branches and worktrees with disjoint ownership.

Example assignment

> O-13, pinned public restore function supplied. Propose a Node 24 fix for restore.mjs and a synthetic test in restore.test.mjs. Preserve a competing destination created just before publication. Return code and test assumptions. Leave integration and publishing to Codex.

## Integrate and review

Keep credentials and private paths out of outputs. If a worker fails, retry a bounded assignment under the same isolation requirements or finish locally. Record the change of ownership on Trello.

Treat output as an untrusted proposal. Inspect edits, reject out-of-scope changes, reproduce failure cases and run focused tests against temporary fixtures. Check the combined staged diff, run `npm run check` and verify affected UI. Record accepted work, rejected suggestions and test results on Trello without transcripts.

Codex pushes and opens the PR. Use [orbit-neon-review](../orbit-neon-review/SKILL.md) for a fresh Gemini 4 Neon High review and evidence-backed debate through the installed verifier. Never use a worker conversation as gate evidence. Every push invalidates the previous review. Merge only with authorization after all required checks pass and review threads are resolved.
