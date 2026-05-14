import { create } from "zustand";
import type { ParseRecipeOutput } from "@smart-cooking/recipe-schema";
import type { RecipeId } from "@smart-cooking/shared-types";
import type { schedule } from "@smart-cooking/scheduler";

type Phase = "input" | "recipes" | "schedule" | "execute";

interface TodayState {
  phase: Phase;
  dishNames: string[];
  selectedRecipeIds: RecipeId[];
  generatedRecipes: ParseRecipeOutput[];
  preferencesMap: Record<number, string>;
  timeline: ReturnType<typeof schedule>["timeline"];
  totalDuration: number;
  completedSteps: Set<string>;

  setPhase: (phase: Phase) => void;
  setDishNames: (dishNames: string[]) => void;
  setSelectedRecipeIds: (ids: RecipeId[]) => void;
  setGeneratedRecipes: (recipes: ParseRecipeOutput[]) => void;
  setPreferencesMap: (map: Record<number, string>) => void;
  setTimeline: (timeline: ReturnType<typeof schedule>["timeline"]) => void;
  setTotalDuration: (duration: number) => void;
  setCompletedSteps: (steps: Set<string>) => void;
  reset: () => void;
}

const initialState = {
  phase: "input" as Phase,
  dishNames: [""],
  selectedRecipeIds: [] as RecipeId[],
  generatedRecipes: [] as ParseRecipeOutput[],
  preferencesMap: {} as Record<number, string>,
  timeline: [] as ReturnType<typeof schedule>["timeline"],
  totalDuration: 0,
  completedSteps: new Set<string>(),
};

export const useTodayStore = create<TodayState>((set) => ({
  ...initialState,

  setPhase: (phase) => set({ phase }),
  setDishNames: (dishNames) => set({ dishNames }),
  setSelectedRecipeIds: (selectedRecipeIds) => set({ selectedRecipeIds }),
  setGeneratedRecipes: (generatedRecipes) => set({ generatedRecipes }),
  setPreferencesMap: (preferencesMap) => set({ preferencesMap }),
  setTimeline: (timeline) => set({ timeline }),
  setTotalDuration: (totalDuration) => set({ totalDuration }),
  setCompletedSteps: (completedSteps) => set({ completedSteps }),
  reset: () => set({ ...initialState, completedSteps: new Set() }),
}));
