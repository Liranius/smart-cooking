import { localDate } from "@/lib/local-date";
import { RecipeSnapshot } from "@smart-cooking/recipe-schema";
import type {
  SessionId,
  ScheduledStep,
  ResourceSnapshot,
  RecipeId,
  DateString,
  SessionStatus,
} from "@smart-cooking/shared-types";
import type {
  CookingSessionRow,
  CookingSessionRecipeRow,
  ScheduledStepRow,
} from "@smart-cooking/sqlite-schema";
import { db } from "../client";
import { rowToSession, rowToScheduledStep, newSessionId } from "../mappers";
import { checkSnapshotSteps, type PlannedRecipe } from "../session-snapshot";
import type { SqlStatement } from "../sqlite.worker";

export async function getAllSessions() {
  const rows = await db.query<
    Pick<CookingSessionRow, "id" | "date" | "status" | "immutable"> & {
      recipeCount: number;
      snapshotCount: number;
      totalDurationSec: number;
    }
  >(
    `SELECT c.id, c.date, c.status, c.immutable, c.total_duration_sec AS totalDurationSec,
            COUNT(r.recipe_id) AS recipeCount, COUNT(r.snapshot) AS snapshotCount
     FROM cooking_session c LEFT JOIN cooking_session_recipe r ON r.session_id=c.id
     GROUP BY c.id ORDER BY c.created_at DESC,c.rowid DESC`,
  );
  return rows.map((row) => ({ ...row, id: row.id as SessionId, immutable: row.immutable === 1 }));
}

async function readSession(row: CookingSessionRow | undefined) {
  if (!row) return null;
  const session = rowToSession(row);
  const [links, steps] = await Promise.all([
    db.query<CookingSessionRecipeRow>(
      "SELECT * FROM cooking_session_recipe WHERE session_id=? ORDER BY rowid",
      [session.id],
    ),
    db.query<ScheduledStepRow>(
      "SELECT * FROM scheduled_step WHERE session_id=? ORDER BY start_sec,rowid",
      [session.id],
    ),
  ]);
  const recipes: PlannedRecipe[] = links.flatMap((link) =>
    link.snapshot === null
      ? []
      : [
          {
            ...RecipeSnapshot.parse(JSON.parse(link.snapshot)),
            snapshotId: link.recipe_id as RecipeId,
            sourceRecipeId: (link.source_recipe_id ?? undefined) as RecipeId | undefined,
          },
        ],
  );
  return {
    ...session,
    recipeIds: links.map((link) => link.recipe_id as RecipeId),
    recipes,
    schedule: steps.map(rowToScheduledStep),
  };
}

export async function getSessionById(id: SessionId) {
  const rows = await db.query<CookingSessionRow>("SELECT * FROM cooking_session WHERE id=?", [id]);
  return readSession(rows[0]);
}

export async function getTodaySession(date: DateString) {
  const rows = await db.query<CookingSessionRow>(
    "SELECT * FROM cooking_session WHERE date=? AND immutable=0 ORDER BY created_at DESC,rowid DESC LIMIT 1",
    [date],
  );
  return readSession(rows[0]);
}

export async function savePlan({
  date,
  resourcesSnapshot,
  recipes,
  schedule,
  totalDurationSec,
}: {
  date: DateString;
  resourcesSnapshot: ResourceSnapshot;
  recipes: PlannedRecipe[];
  schedule: ScheduledStep[];
  totalDurationSec: number;
}) {
  if (date !== localDate()) throw new Error("日期已变更，请重新生成工序");
  const id = newSessionId();
  const now = Date.now();
  if (!recipes.length) throw new Error("计划缺少菜谱");
  const statements: SqlStatement[] = [
    {
      sql: `INSERT INTO cooking_session(id,date,status,resources_snapshot,total_duration_sec,created_at,updated_at)
    VALUES(?,?,'planning',?,?,?,?)`,
      params: [id, date, JSON.stringify(resourcesSnapshot), totalDurationSec, now, now],
    },
  ];
  for (const { snapshotId, sourceRecipeId, ...draft } of recipes) {
    const recipe = RecipeSnapshot.parse(draft);
    checkSnapshotSteps(
      recipe,
      schedule.filter((step) => step.recipeId === snapshotId).map((step) => step.stepId),
    );
    statements.push({
      sql: "INSERT INTO cooking_session_recipe(session_id,recipe_id,source_recipe_id,snapshot) VALUES(?,?,?,?)",
      params: [id, snapshotId, sourceRecipeId ?? null, JSON.stringify(recipe)],
    });
  }
  for (const step of schedule) {
    statements.push({
      sql: "INSERT INTO scheduled_step(id,session_id,step_id,recipe_id,start_sec,end_sec) VALUES(?,?,?,?,?,?)",
      params: [step.id, id, step.stepId, step.recipeId, step.startSec, step.endSec],
    });
  }
  await db.batch(statements);
  return { id, timeline: schedule.map((step) => ({ ...step, sessionId: id })) };
}

export async function updateSessionStatus(
  id: SessionId,
  status: Exclude<SessionStatus, "planning">,
) {
  await db.batch([
    {
      sql: "UPDATE cooking_session SET status=?, updated_at=? WHERE id=? AND date=? AND immutable=0 AND status=?",
      params: [status, Date.now(), id, localDate(), status === "done" ? "cooking" : "planning"],
      requireChanges: true,
    },
  ]);
}

export async function deleteSession(id: SessionId): Promise<void> {
  await db.exec("DELETE FROM cooking_session WHERE id = ?", [id]);
}

export async function batchDeleteSessions(ids: SessionId[]): Promise<void> {
  if (ids.length === 0) return;
  const placeholders = ids.map(() => "?").join(",");
  await db.exec(`DELETE FROM cooking_session WHERE id IN (${placeholders})`, ids);
}

// ── Stale session handling ──

export async function markStaleSessionsImmutable(todayDate: DateString): Promise<void> {
  const stale = await db.query(
    "SELECT 1 FROM cooking_session WHERE date < ? AND immutable=0 LIMIT 1",
    [todayDate],
  );
  if (!stale.length) return;
  await db.exec("UPDATE cooking_session SET immutable = 1 WHERE date < ? AND immutable = 0", [
    todayDate,
  ]);
}
