import { db } from "../client";
import { rowToIngredient, newIngredientId } from "../mappers";
import type { Ingredient, IngredientId } from "@smart-cooking/shared-types";
import type { IngredientRow } from "@smart-cooking/sqlite-schema";

export async function getAllIngredients(): Promise<Ingredient[]> {
  const rows = await db.query<IngredientRow>("SELECT * FROM ingredient ORDER BY created_at DESC");
  return rows.map((r) => rowToIngredient(r));
}

export async function getIngredientById(id: IngredientId): Promise<Ingredient | null> {
  const rows = await db.query<IngredientRow>("SELECT * FROM ingredient WHERE id = ?", [id]);
  if (rows.length === 0) return null;
  return rowToIngredient(rows[0]);
}

export async function getIngredientByName(name: string): Promise<Ingredient | null> {
  const rows = await db.query<IngredientRow>("SELECT * FROM ingredient WHERE name = ?", [name]);
  if (rows.length === 0) return null;
  return rowToIngredient(rows[0]);
}

export async function upsertIngredient(
  ing: Omit<Ingredient, "id" | "usageCount" | "createdAt"> & { id?: IngredientId },
): Promise<Ingredient> {
  const existing = await getIngredientByName(ing.name);
  if (existing) {
    await db.exec(
      "UPDATE ingredient SET default_unit = ?, category = ?, archived = ? WHERE id = ?",
      [ing.defaultUnit ?? null, ing.category, ing.archived ? 1 : 0, existing.id],
    );
    return {
      ...existing,
      defaultUnit: ing.defaultUnit,
      category: ing.category,
      archived: ing.archived,
    };
  }

  const id = ing.id ?? newIngredientId();
  const now = Date.now();
  await db.exec(
    `INSERT INTO ingredient(id, name, default_unit, category, usage_count, archived, created_at)
     VALUES(?, ?, ?, ?, 0, ?, ?)`,
    [id, ing.name, ing.defaultUnit ?? null, ing.category, ing.archived ? 1 : 0, now],
  );
  return {
    id,
    name: ing.name,
    defaultUnit: ing.defaultUnit,
    category: ing.category,
    usageCount: 0,
    archived: ing.archived,
    createdAt: now,
  };
}

export async function incrementUsage(id: IngredientId): Promise<void> {
  await db.exec("UPDATE ingredient SET usage_count = usage_count + 1 WHERE id = ?", [id]);
}

export async function archiveIngredient(id: IngredientId): Promise<void> {
  await db.exec("UPDATE ingredient SET archived = 1 WHERE id = ?", [id]);
}

export async function batchDeleteIngredients(ids: IngredientId[]): Promise<void> {
  for (const id of ids) {
    await archiveIngredient(id);
  }
}
