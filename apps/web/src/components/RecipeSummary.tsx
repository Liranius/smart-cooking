import type { ReactNode } from "react";
import type { PlannedRecipe } from "@/db/session-snapshot";

export function RecipeSummary({
  recipe,
  children,
}: {
  recipe: PlannedRecipe;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-md border p-3">
      <div className="flex items-center justify-between gap-2">
        <strong className="break-words min-w-0">{recipe.recipeName}</strong>
        {children}
      </div>
      <p className="text-sm text-muted-foreground break-words">
        {recipe.ingredients
          .map(
            (item) => `${item.name} ${item.amount}${item.unit}${item.optional ? "（可选）" : ""}`,
          )
          .join("、")}
      </p>
    </div>
  );
}
