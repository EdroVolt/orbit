---
name: orbit-neon-review
description: Independently review an Orbit pull request, debate findings with Antigravity Gemini Neon and verify merge readiness. Use before every Orbit merge and after changes to a reviewed head.
---

# Review and debate with Neon

For Orbit, use the trusted verifier in [CHECKS.md](../../../CHECKS.md) to invoke Neon for steps 2 and 3. The CLI examples below describe the underlying process. Standalone conversations cannot satisfy the required GitHub check. After approval, record the receipt on Trello and run publish. Verify both checks come from Orbit checks EdroVolt.

1. Fetch origin. Match the GitHub PR head to the local commit, inspect the base-to-head diff and run the project checks. Form an independent assessment. Review lockfile and workflow changes even if they need separate treatment.
2. Run `agy models` and select Gemini Neon High when available. Use a fresh conversation for each PR. Supply the actual reviewed diff as a prompt argument using an argument array, avoiding shell interpolation. Use `agy --model gemini-4-neon-high --mode plan --output-format json -p <prompt>`. Request a plain-text review with no commands, edits or external actions. Include the SHA and ask for evidence, impact, tests and a merge recommendation. Send only screened public changes. Split large diffs into labeled sections and disclose exclusions. Never send credentials, live data or unreviewed local context.
3. Verify a substantive response and retain its conversation ID. A successful exit with denied tools or an empty response is insufficient. Resume with `--conversation <id>` and the same model. Challenge the strongest claim or an overlooked failure mode using concrete evidence. Ask for a counterargument and revised verdict. Resolve disagreements by testing.
4. Fix confirmed defects, push, rerun checks and repeat review and debate on the new head. Summarize the reviewed SHA, findings, remaining risks and disposition on Trello. If Neon is unavailable or a blocker remains, record it and leave the PR open.
5. Merge only with user authorization, passing checks, resolved threads, an up-to-date branch and the reviewed SHA as the expected head. Never self-approve or bypass protection. Verify the merge, fast-forward a clean local main, compare it with the remote, check main CI and complete the Trello handoff. Preserve other sessions' changes.
