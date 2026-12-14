import { RecipeSnapshot, type ParseRecipeOutput } from "@smart-cooking/recipe-schema";
import type { SqlStatement } from "../sqlite.worker";
import { db } from "../client";
import {
  rowToRecipe,
  rowToRecipeIngredient,
  rowToStep,
  rowToStepResource,
  newIngredientId,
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

// Keep the recipe, ingredients, steps and dependency edges together. A missing
// resource or duplicate ingredient must not leave a partial library entry.
export async function saveRecipeWithDetails(draft: ParseRecipeOutput) {
  const recipe = RecipeSnapshot.parse(draft);
  const recipeId = newRecipeId();
  const now = Date.now();
  const statements: SqlStatement[] = [
    {
      sql: `INSERT INTO recipe(id,name,dish_name,description,servings,immutable,created_at,updated_at)
         VALUES(?,?,?,?,?,1,?,?)`,
      params: [
        recipeId,
        recipe.recipeName,
        recipe.dishName,
        recipe.description ?? null,
        recipe.servings,
        now,
        now,
      ],
    },
  ];
  for (const item of recipe.ingredients) {
    statements.push(
      {
        sql: `INSERT INTO ingredient(id,name,default_unit,category,created_at)
           VALUES(?,?,?,?,?) ON CONFLICT(name) DO UPDATE SET
           default_unit=excluded.default_unit,category=excluded.category,archived=0`,
        params: [newIngredientId(), item.name, item.unit, item.category, now],
      },
      {
        sql: `INSERT INTO recipe_ingredient(recipe_id,ingredient_id,amount,unit,optional)
           VALUES(?,(SELECT id FROM ingredient WHERE name=?),?,?,?)`,
        params: [recipeId, item.name, item.amount, item.unit, item.optional ? 1 : 0],
      },
    );
  }

  // Insert every step before its links. Dependencies may point forward.
  const ids = new Map<string, StepId>();
  for (const [index, step] of recipe.steps.entries()) {
    const id = newStepId();
    ids.set(step.tempId, id);
    statements.push({
      sql: `INSERT INTO step(id,recipe_id,order_index,description,duration_sec,needs_attention)
           VALUES(?,?,?,?,?,?)`,
      params: [
        id,
        recipeId,
        index + 1,
        step.description,
        step.durationSec,
        step.needsAttention ? 1 : 0,
      ],
    });
  }
  for (const step of recipe.steps) {
    const id = ids.get(step.tempId);
    for (const ref of step.resources) {
      statements.push({
        sql: `INSERT INTO step_resource(step_id,resource_id,count) VALUES(?,?,?)
             ON CONFLICT(step_id,resource_id) DO UPDATE SET count=count+excluded.count`,
        params: [id, ref.resourceId, ref.count],
      });
    }
    for (const dep of step.dependsOn) {
      statements.push({
        sql: "INSERT INTO step_dependency(step_id,depends_on,tight) VALUES(?,?,?)",
        params: [id, ids.get(dep.stepId), dep.tight ? 1 : 0],
      });
    }
  }
  await db.batch(statements);
  return recipeId;
}
