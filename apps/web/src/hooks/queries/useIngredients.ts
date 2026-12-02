import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as ingredientRepo from "@/db/repositories/ingredient.repo";
import type { Ingredient, IngredientId } from "@smart-cooking/shared-types";

export function useIngredients() {
  return useQuery({ queryKey: ["ingredients"], queryFn: ingredientRepo.getAllIngredients });
}

export function useIngredient(id: IngredientId) {
  return useQuery({
    queryKey: ["ingredients", id],
    queryFn: () => ingredientRepo.getIngredientById(id),
    enabled: !!id,
  });
}

export function useUpsertIngredient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (
      ing: Omit<Ingredient, "id" | "usageCount" | "createdAt"> & { id?: IngredientId },
    ) => ingredientRepo.upsertIngredient(ing),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ingredients"] }),
  });
}

export function useBatchDeleteIngredients() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: IngredientId[]) => ingredientRepo.batchDeleteIngredients(ids),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ingredients"] }),
  });
}
