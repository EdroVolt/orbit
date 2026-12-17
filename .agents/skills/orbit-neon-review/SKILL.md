---
name: orbit-neon-review
description: Independently review an Orbit pull request, debate findings with Antigravity Gemini Neon and verify merge readiness. Use before every Orbit merge and after changes to a reviewed head.
---

# Review and debate with Neon

Use the trusted verifier in [CHECKS.md](../../../CHECKS.md) outside the checkout. Standalone conversations cannot satisfy the required GitHub check. After approval, record the receipt on Trello and run `node $gate publish <PR>`. Verify both checks come from Orbit checks EdroVolt.

After [delegated implementation](../orbit-delegate/SKILL.md), verify worker changes locally. Start the trusted review in a fresh Neon High conversation, isolated from all Medium workers. Only the verifier may resume that review for debate. Record the independent verdict separately from worker findings.

1. Fetch origin. Match the GitHub PR head to the local commit, inspect the base-to-head diff and run the project checks. Form an independent assessment. Review lockfile and workflow changes even if they need separate treatment.
2. Screen the complete public diff for sensitive content. Stop if found. Run `node $gate review <PR> <screened-full-SHA>` with the installed verifier. It starts a fresh Gemini 4 Neon High conversation and sends the pinned changes in segments.
3. Verify a substantive response. Run `node $gate debate <PR> "<specific challenge>"` with evidence challenging the strongest claim or an overlooked failure mode. The verifier resumes the same conversation. Resolve disagreements by testing. A hold requires fixes and a new commit.
4. Fix confirmed defects, push, rerun checks and repeat review and debate on the new head. Summarize the reviewed SHA, findings, remaining risks and disposition on Trello. If Neon is unavailable or a blocker remains, record it and leave the PR open.
5. Merge only with user authorization, passing checks, resolved threads, an up-to-date branch and the reviewed SHA as the expected head. Never self-approve or bypass protection. Verify the merge, fast-forward a clean local main, compare it with the remote, check main CI and complete the Trello handoff. Preserve other sessions' changes.
