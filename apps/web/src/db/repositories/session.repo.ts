import { db } from "../client";
import { rowToSession, rowToScheduledStep, newSessionId, newId } from "../mappers";
import type {
  CookingSession,
  SessionId,
  ScheduledStep,
  ResourceSnapshot,
  RecipeId,
  DateString,
} from "@smart-cooking/shared-types";
import type { CookingSessionRow, ScheduledStepRow } from "@smart-cooking/sqlite-schema";

// ── CookingSession CRUD ──

export async function getAllSessions(): Promise<CookingSession[]> {
  const rows = await db.query<CookingSessionRow>(
    "SELECT * FROM cooking_session ORDER BY created_at DESC",
  );
  const sessions = await Promise.all(
    rows.map(async (r) => {
      const session = rowToSession(r);
      session.recipeIds = await getSessionRecipeIds(session.id);
      session.schedule = await getScheduledSteps(session.id);
      return session;
    }),
  );
  return sessions;
}

export async function getSessionById(id: SessionId): Promise<CookingSession | null> {
  const rows = await db.query<CookingSessionRow>("SELECT * FROM cooking_session WHERE id = ?", [
    id,
  ]);
  if (rows.length === 0) return null;
  const session = rowToSession(rows[0]);
  session.recipeIds = await getSessionRecipeIds(id);
  session.schedule = await getScheduledSteps(id);
  return session;
}

export async function getTodaySession(date: DateString): Promise<CookingSession | null> {
  const rows = await db.query<CookingSessionRow>("SELECT * FROM cooking_session WHERE date = ?", [
    date,
  ]);
  if (rows.length === 0) return null;
  const session = rowToSession(rows[0]);
  session.recipeIds = await getSessionRecipeIds(session.id);
  session.schedule = await getScheduledSteps(session.id);
  return session;
}

export async function createSession(
  date: DateString,
  resourcesSnapshot: ResourceSnapshot,
  recipeIds: RecipeId[],
): Promise<CookingSession> {
  const id = newSessionId();
  const now = Date.now();
  const session: CookingSession = {
    id,
    date,
    status: "planning",
    immutable: false,
    resourcesSnapshot,
    recipeIds,
    schedule: [],
    totalDurationSec: 0,
    createdAt: now,
    updatedAt: now,
  };

  await db.exec(
    `INSERT INTO cooking_session(id, date, status, notes, immutable, resources_snapshot, total_duration_sec, created_at, updated_at)
     VALUES(?, ?, ?, NULL, 0, ?, 0, ?, ?)`,
    [id, date, "planning", JSON.stringify(resourcesSnapshot), now, now],
  );

  for (const recipeId of recipeIds) {
    await db.exec("INSERT INTO cooking_session_recipe(session_id, recipe_id) VALUES(?, ?)", [
      id,
      recipeId,
    ]);
  }

  return session;
}

export async function updateSessionStatus(
  id: SessionId,
  status: "planning" | "cooking" | "done",
): Promise<void> {
  const now = Date.now();
  await db.exec("UPDATE cooking_session SET status = ?, updated_at = ? WHERE id = ?", [
    status,
    now,
    id,
  ]);
}

export async function updateSession(
  id: SessionId,
  updates: { notes?: string; totalDurationSec?: number; schedule?: ScheduledStep[] },
): Promise<void> {
  const now = Date.now();
  if (updates.notes !== undefined) {
    await db.exec("UPDATE cooking_session SET notes = ?, updated_at = ? WHERE id = ?", [
      updates.notes,
      now,
      id,
    ]);
  }
  if (updates.totalDurationSec !== undefined) {
    await db.exec(
      "UPDATE cooking_session SET total_duration_sec = ?, updated_at = ? WHERE id = ?",
      [updates.totalDurationSec, now, id],
    );
  }
  if (updates.schedule) {
    await db.exec("DELETE FROM scheduled_step WHERE session_id = ?", [id]);
    for (const ss of updates.schedule) {
      const scheduledId = ss.id || newId();
      await db.exec(
        "INSERT INTO scheduled_step(id, session_id, step_id, recipe_id, start_sec, end_sec) VALUES(?, ?, ?, ?, ?, ?)",
        [scheduledId, id, ss.stepId, ss.recipeId, ss.startSec, ss.endSec],
      );
    }
  }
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
  await db.exec("UPDATE cooking_session SET immutable = 1 WHERE date < ? AND immutable = 0", [
    todayDate,
  ]);
}

// ── Helpers ──

async function getSessionRecipeIds(sessionId: SessionId): Promise<RecipeId[]> {
  const rows = await db.query<Record<string, unknown>>(
    "SELECT recipe_id FROM cooking_session_recipe WHERE session_id = ?",
    [sessionId],
  );
  return rows.map((r) => r.recipe_id as RecipeId);
}

async function getScheduledSteps(sessionId: SessionId): Promise<ScheduledStep[]> {
  const rows = await db.query<ScheduledStepRow>(
    "SELECT * FROM scheduled_step WHERE session_id = ? ORDER BY start_sec",
    [sessionId],
  );
  return rows.map((r) => rowToScheduledStep(r));
}
