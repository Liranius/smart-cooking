-- 元数据表: 用于 migration 版本跟踪
CREATE TABLE IF NOT EXISTS _meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- ============== 资源 ==============
CREATE TABLE device (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  exclusive   INTEGER NOT NULL CHECK (exclusive IN (0,1)),
  created_at  INTEGER NOT NULL
);

CREATE TABLE resource (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  type        TEXT NOT NULL,
  amount      INTEGER NOT NULL CHECK (amount >= 1),
  device_id   TEXT REFERENCES device(id) ON DELETE SET NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX idx_resource_device ON resource(device_id);
CREATE INDEX idx_resource_type   ON resource(type);

-- ============== 食材 ==============
CREATE TABLE ingredient (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL UNIQUE,
  default_unit  TEXT,
  category      TEXT NOT NULL,
  usage_count   INTEGER NOT NULL DEFAULT 0,
  archived      INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0,1)),
  created_at    INTEGER NOT NULL
);
CREATE INDEX idx_ingredient_archived ON ingredient(archived);
CREATE INDEX idx_ingredient_category ON ingredient(category);

-- ============== 菜谱 ==============
CREATE TABLE recipe (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL UNIQUE,
  dish_name    TEXT NOT NULL,
  description  TEXT,
  servings     INTEGER NOT NULL CHECK (servings >= 1),
  immutable    INTEGER NOT NULL DEFAULT 1 CHECK (immutable IN (0,1)),
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX idx_recipe_dish_name ON recipe(dish_name);

CREATE TABLE recipe_ingredient (
  recipe_id      TEXT NOT NULL REFERENCES recipe(id)     ON DELETE CASCADE,
  ingredient_id  TEXT NOT NULL REFERENCES ingredient(id) ON DELETE RESTRICT,
  amount         REAL NOT NULL,
  unit           TEXT NOT NULL,
  optional       INTEGER NOT NULL DEFAULT 0 CHECK (optional IN (0,1)),
  PRIMARY KEY (recipe_id, ingredient_id)
);
CREATE INDEX idx_recipe_ing_recipe ON recipe_ingredient(recipe_id);
CREATE INDEX idx_recipe_ing_ing    ON recipe_ingredient(ingredient_id);

-- ============== 步骤 ==============
CREATE TABLE step (
  id              TEXT PRIMARY KEY,
  recipe_id       TEXT NOT NULL REFERENCES recipe(id) ON DELETE CASCADE,
  order_index     INTEGER NOT NULL,
  description     TEXT NOT NULL,
  duration_sec    INTEGER NOT NULL CHECK (duration_sec >= 0),
  needs_attention INTEGER NOT NULL CHECK (needs_attention IN (0,1))
);
CREATE INDEX idx_step_recipe ON step(recipe_id);

CREATE TABLE step_resource (
  step_id      TEXT NOT NULL REFERENCES step(id)     ON DELETE CASCADE,
  resource_id  TEXT NOT NULL REFERENCES resource(id) ON DELETE RESTRICT,
  count        INTEGER NOT NULL DEFAULT 1 CHECK (count >= 1),
  PRIMARY KEY (step_id, resource_id)
);

CREATE TABLE step_dependency (
  step_id      TEXT NOT NULL REFERENCES step(id) ON DELETE CASCADE,
  depends_on   TEXT NOT NULL REFERENCES step(id) ON DELETE CASCADE,
  PRIMARY KEY (step_id, depends_on),
  CHECK (step_id <> depends_on)
);

-- ============== 烹饪历史 ==============
CREATE TABLE cooking_session (
  id                   TEXT PRIMARY KEY,
  date                 TEXT NOT NULL,                 -- YYYY-MM-DD
  status               TEXT NOT NULL CHECK (status IN ('planning','cooking','done')),
  notes                TEXT,
  immutable            INTEGER NOT NULL DEFAULT 0 CHECK (immutable IN (0,1)),
  resources_snapshot   TEXT NOT NULL,                 -- JSON
  total_duration_sec   INTEGER NOT NULL DEFAULT 0,
  created_at           INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL
);
CREATE INDEX idx_session_date   ON cooking_session(date);
CREATE INDEX idx_session_status ON cooking_session(status);

CREATE TABLE cooking_session_recipe (
  session_id   TEXT NOT NULL REFERENCES cooking_session(id) ON DELETE CASCADE,
  recipe_id    TEXT NOT NULL REFERENCES recipe(id)          ON DELETE RESTRICT,
  PRIMARY KEY (session_id, recipe_id)
);

CREATE TABLE scheduled_step (
  id           TEXT PRIMARY KEY,
  session_id   TEXT NOT NULL REFERENCES cooking_session(id) ON DELETE CASCADE,
  step_id      TEXT NOT NULL REFERENCES step(id)            ON DELETE RESTRICT,
  recipe_id    TEXT NOT NULL REFERENCES recipe(id)          ON DELETE RESTRICT,
  start_sec    INTEGER NOT NULL CHECK (start_sec >= 0),
  end_sec      INTEGER NOT NULL CHECK (end_sec >= start_sec)
);
CREATE INDEX idx_sched_session ON scheduled_step(session_id);

-- ============== 应用偏好 (LLM 配置等) ==============
CREATE TABLE app_setting (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL                  -- JSON
);

-- 标记当前 schema 版本
INSERT INTO _meta(key, value) VALUES ('schema_version', '1');
