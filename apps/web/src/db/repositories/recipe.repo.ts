import { db } from "../client";
import {
  rowToRecipe,
  rowToRecipeIngredient,
  rowToStep,
  rowToStepResource,
  newRecipeId,
  newStepId,
} from "../mappers";
import type {
  Recipe,
  RecipeId,
  RecipeWithDetails,
  RecipeIngredient,
  Step,
  StepId,
  Ingredient,
} from "@smart-cooking/shared-types";
import type { RecipeRow, StepRow, StepResourceRow } from "@smart-cooking/sqlite-schema";

// ── Recipe CRUD ──

export async function getAllRecipes(): Promise<Recipe[]> {
  const rows = await db.query<RecipeRow>("SELECT * FROM recipe ORDER BY created_at DESC");
  return rows.map((r) => rowToRecipe(r));
}

export async function getRecipeById(id: RecipeId): Promise<Recipe | null> {
  const rows = await db.query<RecipeRow>("SELECT * FROM recipe WHERE id = ?", [id]);
  if (rows.length === 0) return null;
  return rowToRecipe(rows[0]);
}

export async function getRecipeWithDetails(id: RecipeId): Promise<RecipeWithDetails | null> {
  const recipe = await getRecipeById(id);
  if (!recipe) return null;

  const ingredients = await getRecipeIngredients(id);
  const steps = await getRecipeSteps(id);
  return { ...recipe, ingredients, steps };
}

export async function insertRecipe(
  recipe: Omit<Recipe, "id" | "immutable" | "createdAt" | "updatedAt"> & { id?: RecipeId },
): Promise<Recipe> {
  const id = recipe.id ?? newRecipeId();
  const now = Date.now();
  await db.exec(
    `INSERT INTO recipe(id, name, dish_name, description, servings, immutable, created_at, updated_at)
     VALUES(?, ?, ?, ?, ?, 1, ?, ?)`,
    [id, recipe.name, recipe.dishName, recipe.description ?? null, recipe.servings, now, now],
  );
  return {
    id,
    name: recipe.name,
    dishName: recipe.dishName,
    description: recipe.description,
    servings: recipe.servings,
    immutable: true,
    createdAt: now,
    updatedAt: now,
  };
}

export async function deleteRecipe(id: RecipeId): Promise<void> {
  await db.exec("DELETE FROM recipe WHERE id = ?", [id]);
}

export async function batchDeleteRecipes(ids: RecipeId[]): Promise<void> {
  if (ids.length === 0) return;
  const placeholders = ids.map(() => "?").join(",");
  await db.exec(`DELETE FROM recipe WHERE id IN (${placeholders})`, ids);
}

// ── RecipeIngredients ──

export async function getRecipeIngredients(
  recipeId: RecipeId,
): Promise<(RecipeIngredient & { ingredient: Ingredient })[]> {
  const rows = await db.query<Record<string, unknown>>(
    `SELECT ri.*, i.name as ing_name, i.default_unit as ing_default_unit,
            i.category as ing_category, i.usage_count as ing_usage_count,
            i.archived as ing_archived, i.created_at as ing_created_at
     FROM recipe_ingredient ri
     JOIN ingredient i ON ri.ingredient_id = i.id
     WHERE ri.recipe_id = ?`,
    [recipeId],
  );
  return rows.map((r) => {
    const ri = rowToRecipeIngredient({
      recipe_id: r.recipe_id as string,
      ingredient_id: r.ingredient_id as string,
      amount: r.amount as number,
      unit: r.unit as string,
      optional: r.optional as number,
    });
    const ing: Ingredient = {
      id: r.ingredient_id as Ingredient["id"],
      name: r.ing_name as string,
      defaultUnit: (r.ing_default_unit as string) ?? undefined,
      category: r.ing_category as Ingredient["category"],
      usageCount: r.ing_usage_count as number,
      archived: Boolean(r.ing_archived),
      createdAt: r.ing_created_at as number,
    };
    return { ...ri, ingredient: ing };
  });
}

export async function insertRecipeIngredients(
  recipeId: RecipeId,
  items: RecipeIngredient[],
): Promise<void> {
  for (const item of items) {
    await db.exec(
      "INSERT INTO recipe_ingredient(recipe_id, ingredient_id, amount, unit, optional) VALUES(?, ?, ?, ?, ?)",
      [recipeId, item.ingredientId, item.amount, item.unit, item.optional ? 1 : 0],
    );
  }
}

// ── Steps ──

export async function getRecipeSteps(recipeId: RecipeId): Promise<Step[]> {
  const stepRows = await db.query<StepRow>(
    "SELECT * FROM step WHERE recipe_id = ? ORDER BY order_index",
    [recipeId],
  );
  const steps = await Promise.all(
    stepRows.map(async (sr) => {
      const step = rowToStep(sr);

      // Load resources for this step
      const resRows = await db.query<StepResourceRow>(
        "SELECT * FROM step_resource WHERE step_id = ?",
        [step.id],
      );
      step.resources = resRows.map((rr) => rowToStepResource(rr));

      // Load dependencies
      const depRows = await db.query<Record<string, unknown>>(
        "SELECT * FROM step_dependency WHERE step_id = ?",
        [step.id],
      );
      step.dependsOn = depRows.map((dr) => ({
        stepId: dr.depends_on as StepId,
        tight: (dr.tight as number) === 1,
      }));

      return step;
    }),
  );
  return steps;
}

export async function insertSteps(recipeId: RecipeId, steps: Step[]): Promise<void> {
  for (const step of steps) {
    const id = step.id || newStepId();
    await db.exec(
      `INSERT INTO step(id, recipe_id, order_index, description, duration_sec, needs_attention)
       VALUES(?, ?, ?, ?, ?, ?)`,
      [
        id,
        recipeId,
        step.orderIndex,
        step.description,
        step.durationSec,
        step.needsAttention ? 1 : 0,
      ],
    );

    for (const ref of step.resources) {
      await db.exec("INSERT INTO step_resource(step_id, resource_id, count) VALUES(?, ?, ?)", [
        id,
        ref.resourceId,
        ref.count,
      ]);
    }

    for (const dep of step.dependsOn) {
      await db.exec("INSERT INTO step_dependency(step_id, depends_on, tight) VALUES(?, ?, ?)", [
        id,
        dep.stepId,
        dep.tight ? 1 : 0,
      ]);
    }
  }
}

export async function saveRecipeWithDetails(
  recipe: Omit<Recipe, "id" | "immutable" | "createdAt" | "updatedAt">,
  ingredients: RecipeIngredient[],
  steps: Step[],
): Promise<Recipe> {
  const saved = await insertRecipe(recipe);
  await insertRecipeIngredients(saved.id, ingredients);
  await insertSteps(saved.id, steps);
  return saved;
}
