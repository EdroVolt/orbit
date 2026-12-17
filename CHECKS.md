# Required GitHub checks

The protected main branch requires current CI and two checks pinned to the private **Orbit checks EdroVolt** GitHub App. A newly pushed commit starts without evidence. GitHub blocks merging while a required check is missing or unfinished. Only the maintainer's trusted PC publishes results. No self-hosted runner executes public PR code.

## Review a PR

Use Node 24 on the provisioned PC. Run these commands from a trusted directory outside the PR. Replace 42 with the PR number. Inspect the public changes first and make your own assessment. Keep secrets and private context out of prompts.

```powershell
$gate = "$env:LOCALAPPDATA\OrbitChecks\evidence.mjs"
node $gate review 42 "<full SHA of the screened public diff>"
```

Stop before review if the diff includes credentials or private payloads. Never pass an unscreened SHA. Read the response. Challenge the strongest claim with a specific objection and evidence, using at least 80 characters. Replace the placeholder with your own argument.

```powershell
node $gate debate 42 "<specific objection, evidence, counterexample and request for a verdict>"
```

The verifier uses Antigravity Gemini 4 Neon High in a fresh temporary directory. It sends the GitHub file patches in segments, resumes the same conversation and requires a substantive counterargument, resolution and explicit approval. A HOLD invalidates the conversation and blocks retries for that SHA. Address the cause, push a new commit and start review again. Only completed results are posted. While evidence is missing the required checks stay expected.

On the Orbit Trello board, move the related card to **Verification**. Add the three values printed by debate to its description as separate plain text lines. Recover them with `node $gate receipt 42` if necessary. Preserve the acceptance checks and add a concise summary of the disagreement and disposition. Keep the card URL and receipt out of public comments.

```powershell
node $gate publish 42
```

The verifier checks for exactly one open, incomplete Verification card containing the PR URL, full head SHA and receipt derived from the conversation. It rechecks the GitHub head and base before publishing. Verify both **Orbit / Trello tracking** and **Orbit / Neon review and debate** on the PR. Repeat from review after any push. Follow AGENTS.md for authorization, merge and handoff.

## Trust and recovery

- GitHub checks attest to the commit at publication time. They do not continuously monitor later card edits or distinguish two PRs sharing an identical commit. Use a separate branch with a unique commit for each task.
- The trust boundary is the maintainer's Windows account, GitHub App and branch administrators. The App reads contents and pull requests and writes checks only on Orbit. No tokens are passed to Actions. Keep this PC and its credentials out of untrusted builds.
- The verifier reads only the Orbit board using a read-only Trello token. GitHub sees no private card content or raw review transcript. Windows Credential Manager holds the App key, Trello credentials and per-PR state. After a PR merges, clean up its cached `head-<sha>` state with `node $gate prune <full-SHA>`. The CLI retains its own conversations.
- A disconnected PC, unavailable Neon, missing access, changed head or missing evidence blocks publication. Split PRs exceeding 100 files or containing truncated patches. Remove or replace unsupported binary files and patchless changes. Check credentials and model availability before retrying. Never substitute successful statuses from another source.
- The installed verifier is a separate, audited copy of scripts/evidence.mjs with @napi-rs/keyring 2.1.3 installed outside the checkout. Review updates manually before deploying a new copy. Keep credentials out of the repository. If the App is replaced, update its IDs and the expected source for both required checks together.
