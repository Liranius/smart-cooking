import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { RefreshCw, Save, Check, X as XIcon } from "lucide-react";
import type { ParseRecipeOutput } from "@smart-cooking/recipe-schema";

interface RecipeCardProps {
  recipe: ParseRecipeOutput;
  index: number;
  onIngredientToggle: (ingIndex: number) => void;
  onRegenerate: () => void;
  onSave: () => void;
  isRegenerating: boolean;
}

export function RecipeCard({
  recipe,
  index,
  onIngredientToggle,
  onRegenerate,
  onSave,
  isRegenerating,
}: RecipeCardProps) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">
            菜谱 {index + 1}: {recipe.recipeName}
          </CardTitle>
          <div className="flex gap-1">
            <Button
              size="sm" variant="outline"
              onClick={onRegenerate}
              disabled={isRegenerating}
            >
              <RefreshCw className={`mr-1 h-3 w-3 ${isRegenerating ? "animate-spin" : ""}`} />
              重生成
            </Button>
            <Button size="sm" variant="outline" onClick={onSave}>
              <Save className="mr-1 h-3 w-3" />
              另存
            </Button>
          </div>
        </div>
        {recipe.description && (
          <p className="text-sm text-muted-foreground">{recipe.description}</p>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Ingredients as toggleable tags */}
        <div>
          <p className="text-xs font-medium text-muted-foreground mb-2">
            食材 ({recipe.ingredients.length} 种)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {recipe.ingredients.map((ing, i) => (
              <button
                key={`${ing.name}-${i}`}
                onClick={() => onIngredientToggle(i)}
                className="group"
              >
                <Badge
                  variant={ing.optional ? "secondary" : "default"}
                  className="cursor-pointer transition-colors"
                >
                  {ing.optional && (
                    <XIcon className="mr-0.5 h-3 w-3 opacity-50 group-hover:opacity-100" />
                  )}
                  {!ing.optional && (
                    <Check className="mr-0.5 h-3 w-3 opacity-50" />
                  )}
                  {ing.name} {ing.amount}{ing.unit}
                </Badge>
              </button>
            ))}
          </div>
        </div>

        {/* Steps summary */}
        <div>
          <p className="text-xs font-medium text-muted-foreground mb-2">
            步骤 ({recipe.steps.length} 步，总计 {recipe.steps.reduce((s, st) => s + st.durationSec, 0)} 秒)
          </p>
          <ol className="space-y-1 text-sm">
            {recipe.steps.map((step) => (
              <li key={step.tempId} className="flex items-start gap-2">
                <span className="text-muted-foreground tabular-nums min-w-[1.5rem]">
                  {step.tempId}.
                </span>
                <span>
                  {step.description}
                  {step.needsAttention && (
                    <Badge variant="secondary" className="ml-1 text-[10px] px-1 py-0">需看火</Badge>
                  )}
                </span>
                <span className="ml-auto text-xs text-muted-foreground whitespace-nowrap">
                  {formatDuration(step.durationSec)}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </CardContent>
    </Card>
  );
}

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec}秒`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m}分${s}秒` : `${m}分钟`;
}
