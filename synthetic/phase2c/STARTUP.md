# Phase 2C-B.4.1 startup rehearsal

Run `node --test synthetic/phase2c/startup.test.mjs` with Node 24. The [approved plan](https://github.com/EdroVolt/orbit/blob/4b559c30e8f3b99faaeef358d2762ead76858e80/docs/PHASE-2C-PLAN.md) limits this to disposable offline fixtures. Run the [B.1–B.3 suite](README.md) alongside it. No service registration, real workspace arguments, dispatch or deployment.

| Check | Fixture | Expected decision |
| --- | --- | --- |
| DP01 | Healthy v7, dispatch held | Continue to ownership checks only |
| DP01 | Missing or unknown safety state, unknown operation | Verify state or refuse unsupported request |
| DP01 | Interrupted upgrade, active recovery, privacy hold or restored ledger | Recovery only |
| DP02 | v3 initializer on separate v7 copy | Inert writer sees table setup and initializer returns 7 |
| DP02 | Guarded v3 request on v7 | Update required, supported 3 and detected 7 |
| DP03 | v0, v8 | Unsupported or update required |
| DP03 | Missing table, renamed column, replaced index, invalid dispatch or privacy marker, orphan, corrupt bytes, unsupported WAL header | Repair or inspect offline before admission |
| DP04 | Wrong identity, missing or empty expected file | Locate workspace, never replace |
| DP04 | Existing or unconfirmed new destination, residual sidecar | Verify destination or state |
| DP04 | Confirmed unused new destination | Eligible for separate initialization only |
| DP05 | Known v6 | Migration required |
| DP05 | Missing approval, exclusivity or safe state, missing or stale snapshot | Refuse upgrade |
| DP05 | Verified matching snapshot, approved exclusive simulation | Reinspect after upgrade. No-op stays pending and thrown failure holds recovery |
| DP11 | v6 rollback against v7 before or after edits | Update required. Preserve the newer database |
| DP11 | Verified matching v6 snapshot before edits, compatible v7 after edits | Eligible for ownership checks |

Example owner guidance for update-required — “Workspace version 7 requires a compatible Orbit build. This build supports version 3. Update Orbit before continuing.” No paths, content or raw exceptions in the decision.

## Entry points for later integration

- Server startup in `src/server/index.ts` calls `openDatabase` in `src/server/store.ts`. Check before directories, SQLite creation, journal changes, migration or service setup. Gate API writes, assistant requests, sync and provider access on admitted ownership.
- The import CLI in `src/cli/import.mjs` opens SQLite directly. It needs the same check before opening a writer. The restore CLI in `src/cli/restore.mjs` needs separate source verification and destination checks before staging or publishing.
- Gate task, routine and weekly scanners, automatic backup, migration and maintenance before any reservation, write or external call. Recheck under ownership. Older binaries can bypass this until B.4.2 retires their launch paths.

The test substitutes one instrumented continuation for downstream writers, workers and providers. Rejections must leave its call list empty. A passing control reaches all simulated roles. Directory contents and database bytes (including schema, rows and version) must match before and after every launch decision. Open fixture connections also compare change counts and version. Only the explicit synthetic upgrade and pre-edit recovery exercise writes.

Workspace identity uses a fixture-only application ID. Approval, exclusivity and external state are simulated. Interruption tracking here lasts only for the fixture lifetime. This check refuses sidecars and WAL files to avoid creating shared-memory files during inspection. B.3 covers WAL snapshots separately. Persistent holds, coordinated locks, safe WAL handling and real entry-point wiring remain release blockers. Discard failed fixtures and rerun with fresh synthetic inputs.
