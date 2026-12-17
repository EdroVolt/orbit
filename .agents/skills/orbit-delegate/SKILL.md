---
name: orbit-delegate
description: Split Orbit implementation, tests, documentation or investigation between Codex and Antigravity Gemini 4 Neon. Use when planning independent work or conserving context. Use orbit-neon-review separately for the merge gate.
---

# Delegate a focused task

Codex owns the plan, privacy checks, interface contracts, integration, tests and release. Follow [AGENTS.md](../../../AGENTS.md) and [orbit-trello](../orbit-trello/SKILL.md). Record the card, base commit, branch, owners and acceptance checks. Reuse existing authorization within its scope.

Assign self-contained changes to Gemini 4 Neon Medium. Run independent tasks concurrently only with disjoint ownership. Keep tiny edits and tightly coupled decisions local. Never delegate secrets, live access, Git operations, deployment or gate publication. Keep the public patch and any synthetic fixtures separate from owner data.

## Send the minimum context

Use `agy models` to confirm the model ID. Review only the relevant public source at the pinned base. Start a fresh conversation in an empty temporary directory for each assignment. Request a text proposal and tests with explicit filenames. Never grant unattended tool permissions. Use a separate branch and worktree if an agent must edit files directly.

Example for PowerShell after inspecting the committed file and setting the approved base SHA in `$base`

```powershell
$source = git show "${base}:restore.mjs" | Out-String
if ($LASTEXITCODE) { throw "Check the pinned source" }
$dir = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid()))
Push-Location $dir.FullName
try {
  $task = "Use only the supplied public text. No tools, files, MCP or network. Propose restore.mjs and a Node 24 regression test. Preserve an existing destination on collision. Return code only, labelled by filename."
  agy --model gemini-4-neon-medium --disable-slash-commands --print-timeout 180s --print ($task + [Environment]::NewLine + $source)
} finally { Pop-Location }
```

A prompt is not a sandbox. Keep credentials and private paths out of prompts and outputs. If a worker fails, retry a bounded assignment or finish locally and record the change of ownership.

## Integrate and review

Treat output as an untrusted proposal. Inspect edits, reject out-of-scope changes, reproduce failure cases and run focused tests against temporary fixtures. Check the combined staged diff, run `npm run check` and verify affected UI. Record accepted work, rejected suggestions and test results on Trello without transcripts.

Codex pushes and opens the PR. Use [orbit-neon-review](../orbit-neon-review/SKILL.md) for a fresh Gemini 4 Neon High review and evidence-backed debate through the installed verifier. Never use a worker conversation as gate evidence. Every push invalidates the previous review. Merge only with authorization after all required checks pass and review threads are resolved.
