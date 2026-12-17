---
name: orbit-trello
description: Track every Orbit task, decision, blocker, PR and verification result on Trello. Use at intake, on status changes and before handoff, including documentation and maintenance work.
---

# Track Orbit work

For PRs, use the exact URL, full head SHA and receipt printed by the [trusted verifier](../../../CHECKS.md) as separate lines in the Verification card description. Keep the evidence summary alongside them. Refresh the lines after each push and publish the required checks before merging.

Use the [Orbit board](https://trello.com/b/VOOtvr3u/orbit-personal-work-hub). Prefer the Trello connector. If its account cannot see this board, open the board in the signed-in browser. Verify the board name before writing.

For [delegated tasks](../orbit-delegate/SKILL.md), record the pinned base, branch, owners, file boundaries and acceptance checks before dispatch. Record the integrated result, verification and unresolved risks separately from the independent Neon verdict. Keep prompts, transcripts and private data off the card.

1. Search all lists by outcome, branch and PR. Reuse a matching card or create one per independently deliverable task. Put related changes for one PR in the same card with separate acceptance checks. Give unrelated follow-ups their own card.
2. Move active work to **In progress**. Record the outcome, branch, acceptance checks and important decisions. Record blockers and next actions promptly. Use **Needs account access** for outstanding sign-in or authorization.
3. On opening a PR, add the PR URL and head SHA, then move to **Verification**. Keep private card details off public GitHub. A task ID is enough. Summarize actual tests, Neon objections and dispositions. Return to **In progress** for rework.
4. Verify acceptance criteria before moving to **Implemented** and marking complete. For code, record merge SHA, CI, local sync and any outstanding rollout. Keep unmerged work in Verification. Reopen if verification fails.
5. Read back the card and report its link. Preserve unrelated notes. Avoid duplicate comments, raw transcripts, secrets, inbox content and personal data.

If access fails, continue safe local work and keep a concise pending update outside Git. Report the gap and reconcile the card as soon as access returns. Never claim a card was updated without checking it.
