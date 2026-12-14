-- Recipe IDs are local to a session. Source IDs are provenance only: a library
-- recipe may be removed independently. Only legacy records lack a snapshot.
ALTER TABLE cooking_session_recipe RENAME TO session_recipe_v2;
ALTER TABLE scheduled_step RENAME TO scheduled_step_v2;
DROP INDEX idx_sched_session;

CREATE TABLE cooking_session_recipe (
  session_id       TEXT NOT NULL REFERENCES cooking_session(id) ON DELETE CASCADE,
  recipe_id        TEXT NOT NULL,
  source_recipe_id TEXT,
  snapshot         TEXT,
  PRIMARY KEY (session_id, recipe_id)
);

CREATE TABLE scheduled_step (
  id         TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  step_id    TEXT NOT NULL,
  recipe_id  TEXT NOT NULL,
  start_sec  INTEGER NOT NULL CHECK (start_sec >= 0),
  end_sec    INTEGER NOT NULL CHECK (end_sec >= start_sec),
  FOREIGN KEY (session_id, recipe_id) REFERENCES cooking_session_recipe(session_id, recipe_id) ON DELETE CASCADE
);
CREATE INDEX idx_sched_session ON scheduled_step(session_id);

INSERT INTO cooking_session_recipe(session_id, recipe_id, source_recipe_id)
SELECT session_id, recipe_id, recipe_id FROM session_recipe_v2;

-- v2 also wrote dish names and temporary step IDs without library links.
-- Preserve the original timeline. A matching name cannot prove its origin.
INSERT INTO cooking_session_recipe(session_id, recipe_id)
SELECT session_id, recipe_id FROM scheduled_step_v2
EXCEPT SELECT session_id, recipe_id FROM session_recipe_v2;

INSERT INTO scheduled_step(id, session_id, step_id, recipe_id, start_sec, end_sec)
SELECT id, session_id, step_id, recipe_id, start_sec, end_sec FROM scheduled_step_v2;

DROP TABLE scheduled_step_v2;
DROP TABLE session_recipe_v2;
