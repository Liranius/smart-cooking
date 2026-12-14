import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as recipeRepo from "@/db/repositories/recipe.repo";
import type { RecipeId } from "@smart-cooking/shared-types";

export function useRecipes() {
  return useQuery({ queryKey: ["recipes"], queryFn: recipeRepo.getAllRecipes });
}

export function useRecipe(id: RecipeId) {
  return useQuery({
    queryKey: ["recipes", id],
    queryFn: () => recipeRepo.getRecipeById(id),
    enabled: !!id,
  });
}

export function useRecipeWithDetails(id: RecipeId) {
  return useQuery({
    queryKey: ["recipes", id, "details"],
    queryFn: () => recipeRepo.getRecipeWithDetails(id),
    enabled: !!id,
  });
}

export function useSaveRecipe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: recipeRepo.saveRecipeWithDetails,
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ["recipes"] }),
        qc.invalidateQueries({ queryKey: ["ingredients"] }),
      ]),
  });
}

export function useBatchDeleteRecipes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: RecipeId[]) => recipeRepo.batchDeleteRecipes(ids),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["recipes"] }),
  });
}
