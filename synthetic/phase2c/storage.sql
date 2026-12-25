-- Unregistered synthetic schema. The synthetic harness owns the transaction and version.
-- NO ACTION on items is intentional. REPLACE would cascade-delete schedules.
CREATE TABLE task_time (
  task_id TEXT PRIMARY KEY REFERENCES items(id) DEFERRABLE INITIALLY DEFERRED,
  revision INTEGER NOT NULL DEFAULT 0 CHECK(revision >= 0),
  plan_day TEXT CHECK(plan_day IS NULL OR (length(plan_day)=10 AND plan_day >= '0001-01-01' AND date(plan_day) IS plan_day)),
  plan_ms INTEGER,
  deadline_day TEXT CHECK(deadline_day IS NULL OR (length(deadline_day)=10 AND deadline_day >= '0001-01-01' AND date(deadline_day) IS deadline_day)),
  deadline_ms INTEGER,
  automatic_alert TEXT NOT NULL DEFAULT 'default' CHECK(automatic_alert IN ('default','on','off')),
  CHECK(plan_day IS NULL OR plan_ms IS NULL),
  CHECK(deadline_day IS NULL OR deadline_ms IS NULL)
) STRICT;
CREATE INDEX task_deadline_instant ON task_time(deadline_ms) WHERE deadline_ms IS NOT NULL;
CREATE INDEX task_deadline_day ON task_time(deadline_day) WHERE deadline_day IS NOT NULL;
CREATE INDEX task_plan_day ON task_time(plan_day) WHERE plan_day IS NOT NULL;
CREATE INDEX task_plan_instant ON task_time(plan_ms) WHERE plan_ms IS NOT NULL;

CREATE TABLE task_alert (
  alert_id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES task_time(task_id),
  anchor TEXT NOT NULL CHECK(anchor IN ('fixed','plan','deadline')),
  fixed_ms INTEGER,
  minutes_before INTEGER CHECK(minutes_before >= 0),
  origin TEXT NOT NULL CHECK(origin IN ('legacy','automatic','manual')),
  retired INTEGER NOT NULL DEFAULT 0 CHECK(retired IN (0,1)),
  CHECK((anchor='fixed' AND fixed_ms IS NOT NULL AND minutes_before IS NULL)
     OR (anchor!='fixed' AND fixed_ms IS NULL AND minutes_before IS NOT NULL))
) STRICT;
CREATE INDEX task_alert_by_task ON task_alert(task_id);
CREATE UNIQUE INDEX one_default ON task_alert(task_id)
  WHERE retired=0 AND anchor='deadline' AND minutes_before=0 AND origin IN ('legacy','automatic');

CREATE TABLE alert_occurrence (
  occurrence_id TEXT PRIMARY KEY,
  alert_id TEXT NOT NULL REFERENCES task_alert(alert_id),
  fire_ms INTEGER NOT NULL,
  expires_ms INTEGER NOT NULL CHECK(expires_ms = fire_ms + 3600000),
  previous_id TEXT UNIQUE REFERENCES alert_occurrence(occurrence_id),
  status TEXT NOT NULL CHECK(status IN ('pending','held','cancelled','superseded','expired','closed')),
  UNIQUE(alert_id,fire_ms)
) STRICT;
CREATE UNIQUE INDEX one_pending ON alert_occurrence(alert_id) WHERE status='pending';
CREATE INDEX ready_alerts ON alert_occurrence(fire_ms) WHERE status='pending';

CREATE TABLE alert_delivery (
  occurrence_id TEXT NOT NULL REFERENCES alert_occurrence(occurrence_id),
  subscription_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('reserved','submitted','unknown','retryable','invalid')),
  attempt_id TEXT,
  updated_ms INTEGER NOT NULL,
  PRIMARY KEY(occurrence_id,subscription_key),
  CHECK(status!='reserved' OR attempt_id IS NOT NULL)
) STRICT;
CREATE TABLE scheduling_gate (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  dispatch_held INTEGER NOT NULL CHECK(dispatch_held IN (0,1)),
  migrated_ms INTEGER NOT NULL
) STRICT;

-- Retain only the retired identifier so a stale client cannot recreate the task.
CREATE TABLE retired_task(task_id TEXT PRIMARY KEY) STRICT;
CREATE TRIGGER forbid_reuse BEFORE INSERT ON items
WHEN EXISTS (SELECT 1 FROM retired_task WHERE task_id=NEW.id)
BEGIN SELECT RAISE(ABORT,'Retired task'); END;
CREATE TRIGGER immutable_id BEFORE UPDATE OF id ON items
WHEN OLD.id IS NOT NEW.id
BEGIN SELECT RAISE(ABORT,'Immutable ID'); END;
CREATE TRIGGER schedule_requires_task BEFORE INSERT ON task_time
WHEN NOT EXISTS (SELECT 1 FROM items WHERE id=NEW.task_id AND json_extract(data,'$.kind')='task')
BEGIN SELECT RAISE(ABORT,'Expected task'); END;
-- "*" denotes a workspace-wide evidence gap. No endpoint strings are stored.
CREATE TABLE migration_hold(
 subscription_key TEXT NOT NULL,
 reason TEXT NOT NULL CHECK(reason IN ('ledger','changed','restored','inflight','unmatched','inactive')),
 PRIMARY KEY(subscription_key,reason)
) STRICT;
PRAGMA user_version=7;
