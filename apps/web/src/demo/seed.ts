import type { ParseRecipeOutput } from "@smart-cooking/recipe-schema";
import type { Resource, RecipeId } from "@smart-cooking/shared-types";
import { getAllResources, seedDefaultResources } from "@/db/repositories/resource.repo";
import { saveRecipeWithDetails } from "@/db/repositories/recipe.repo";
import { useTodayStore } from "@/stores/today";

type Dish = {
  name: string;
  description: string;
  ingredients: [
    string,
    number,
    string,
    ParseRecipeOutput["ingredients"][number]["category"],
    boolean?,
  ][];
  steps: [description: string, minutes: number, tools: Resource["type"][], tight?: boolean][];
};

// The same two-person menu as the README. Resource IDs belong to this kitchen.
const dishes: Dish[] = [
  {
    name: "玉米胡萝卜汤",
    description:
      "玉米切成小段，胡萝卜切成滚刀块，和姜片一起入锅。水开后转小火，慢炖到胡萝卜能用筷子轻松戳透，出锅前再加盐调味。",
    ingredients: [
      ["甜玉米", 1, "根", "vegetable"],
      ["胡萝卜", 1, "根", "vegetable"],
      ["生姜", 3, "片", "seasoning"],
      ["清水", 800, "毫升", "other"],
      ["盐", 2, "克", "seasoning"],
    ],
    steps: [
      ["切玉米和胡萝卜", 4, ["cook", "cuttingBoard", "knife"]],
      ["加水和姜片煮开", 4, ["cook", "stove", "pot"]],
      ["转小火慢炖", 20, ["stove", "pot"]],
      ["加盐盛汤", 2, ["cook", "pot"]],
    ],
  },
  {
    name: "蒜香拍黄瓜",
    description: "黄瓜拍裂后轻腌，倒掉多余水分，再拌入蒜末和香醋。",
    ingredients: [
      ["黄瓜", 2, "根", "vegetable"],
      ["大蒜", 3, "瓣", "seasoning"],
      ["香醋", 1, "勺", "seasoning"],
      ["盐", 2, "克", "seasoning"],
      ["香油", 3, "毫升", "seasoning", true],
    ],
    steps: [
      ["拍黄瓜切蒜", 3, ["cook", "cuttingBoard", "knife"]],
      ["撒盐静置", 12, ["bowl"]],
      ["沥水拌匀", 2, ["cook", "bowl"]],
    ],
  },
  {
    name: "番茄炒蛋",
    description: "鸡蛋先炒至凝固盛出，番茄炒出汁后再把鸡蛋倒回锅。",
    ingredients: [
      ["番茄", 2, "个", "vegetable"],
      ["鸡蛋", 3, "个", "other"],
      ["小葱", 1, "根", "vegetable"],
      ["食用油", 15, "毫升", "seasoning"],
      ["盐", 2, "克", "seasoning"],
    ],
    steps: [
      ["切番茄打蛋", 4, ["cook", "cuttingBoard", "knife"]],
      ["炒蛋盛出", 3, ["cook", "stove", "pan"]],
      ["番茄炒出汁", 5, ["cook", "stove", "pan"]],
      ["回锅翻炒", 3, ["cook", "stove", "pan"], true],
    ],
  },
];

async function seed() {
  await seedDefaultResources();
  const tools = new Map((await getAllResources()).map((resource) => [resource.type, resource.id]));
  const selectedRecipeIds: RecipeId[] = [];
  for (const dish of dishes) {
    const id = await saveRecipeWithDetails({
      dishName: dish.name,
      recipeName: dish.name,
      description: dish.description,
      servings: 2,
      ingredients: dish.ingredients.map(([name, amount, unit, category, optional = false]) => ({
        name,
        amount,
        unit,
        category,
        optional,
      })),
      steps: dish.steps.map(([description, minutes, types, tight = false], i) => ({
        tempId: `s${i + 1}`,
        description,
        durationSec: minutes * 60,
        needsAttention: types.includes("cook"),
        resources: types.map((type) => {
          const resourceId = tools.get(type);
          if (!resourceId) throw new Error(`Missing demo resource: ${type}`);
          return { resourceId, count: 1 };
        }),
        dependsOn: i ? [{ stepId: `s${i}`, tight }] : [],
      })),
    });
    selectedRecipeIds.push(id);
  }
  useTodayStore.setState({ selectedRecipeIds });
}

// The in-memory worker lives for one page load, including route and date changes.
let initial: Promise<void> | undefined;
export function prepareDemo() {
  return (initial ??= seed());
}
