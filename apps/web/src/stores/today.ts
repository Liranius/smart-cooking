import { localDate } from "@/lib/local-date";
import { newRecipeId } from "@/db/mappers";
import { create } from "zustand";
import type { PlannedRecipe } from "@/db/session-snapshot";
import type { RecipeId } from "@smart-cooking/shared-types";
import type { schedule } from "@smart-cooking/scheduler";

type Phase = "input" | "recipes" | "schedule" | "execute" | "done";

interface TodayState {
  date: string;
  newPlan: boolean;
  phase: Phase;
  dishNames: string[];
  selectedRecipeIds: RecipeId[];
  generatedRecipes: PlannedRecipe[];
  preferencesMap: Record<number, string>;
  timeline: ReturnType<typeof schedule>["timeline"];
  totalDuration: number;
  completedSteps: Set<string>;

  reset: () => void;
  startDraft: (recipes?: PlannedRecipe[]) => void;
}

const initialState = {
  newPlan: false,
  phase: "input" as Phase,
  dishNames: [""],
  selectedRecipeIds: [] as RecipeId[],
  generatedRecipes: [] as PlannedRecipe[],
  preferencesMap: {} as Record<number, string>,
  timeline: [] as ReturnType<typeof schedule>["timeline"],
  totalDuration: 0,
  completedSteps: new Set<string>(),
};

export const useTodayStore = create<TodayState>((set) => ({
  ...initialState,
  date: localDate(),
  reset: () => set({ ...initialState, date: localDate(), completedSteps: new Set() }),
  startDraft: (recipes = []) =>
    set({
      ...initialState,
      date: localDate(),
      newPlan: true,
      phase: recipes.length ? "recipes" : "input",
      generatedRecipes: recipes.map((recipe) => ({
        ...structuredClone(recipe),
        snapshotId: newRecipeId(),
      })),
      completedSteps: new Set(),
    }),
}));
