import { demoMode } from "@/demo-mode";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogContent,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  RefreshCw,
  Save,
  Check,
  X as XIcon,
  Pencil,
  Plus,
  Trash2,
  MessageSquarePlus,
} from "lucide-react";
import { AddIngredientDialog } from "@/components/AddIngredientDialog";
import type { ParseRecipeOutput, IngredientDraft } from "@smart-cooking/recipe-schema";
import type { Ingredient } from "@smart-cooking/shared-types";

interface RecipeCardProps {
  recipe: ParseRecipeOutput;
  index: number;
  preferences: string;
  onSetPreferences: (prefs: string) => void;
  onIngredientToggle: (ingIndex: number) => void;
  onRegenerate: () => void;
  onSave: () => void;
  onRemove: () => void;
  isRegenerating: boolean;
  onAddIngredient: (ingredient: IngredientDraft) => void;
  onRemoveIngredient: (ingIndex: number) => void;
  onUpdateIngredientAmount: (ingIndex: number, amount: number) => void;
  ingredients: Ingredient[];
  onSaveToLibrary: (ingredient: IngredientDraft) => Promise<void>;
}

export function RecipeCard({
  recipe,
  index,
  preferences,
  onSetPreferences,
  onIngredientToggle,
  onRegenerate,
  onSave,
  onRemove,
  isRegenerating,
  onAddIngredient,
  onRemoveIngredient,
  onUpdateIngredientAmount,
  ingredients,
  onSaveToLibrary,
}: RecipeCardProps) {
  const [openAddDialog, setOpenAddDialog] = useState(false);
  const [editingIngIdx, setEditingIngIdx] = useState<number | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefsDraft, setPrefsDraft] = useState("");

  const handleStartEditAmount = (ingIdx: number, currentAmount: number) => {
    setEditingIngIdx(ingIdx);
    setEditAmount(String(currentAmount));
  };

  const handleConfirmEditAmount = () => {
    if (editingIngIdx === null) return;
    const amount = Number(editAmount);
    if (isNaN(amount) || amount <= 0 || amount > 10000) return;
    onUpdateIngredientAmount(editingIngIdx, amount);
    setEditingIngIdx(null);
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base break-words min-w-0">
            菜谱 {index + 1}: {recipe.recipeName}
          </CardTitle>
          <div className="flex flex-wrap gap-1">
            {!demoMode && (
              <div className="flex rounded-md border border-input overflow-hidden">
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-none border-0"
                  onClick={onRegenerate}
                  disabled={isRegenerating}
                >
                  <RefreshCw className={`mr-1 h-3 w-3 ${isRegenerating ? "animate-spin" : ""}`} />
                  重生成
                </Button>
                <div className="w-px bg-border" />
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-none border-0 px-2"
                  onClick={() => {
                    setPrefsDraft(preferences);
                    setPrefsOpen(true);
                  }}
                  title="添加修改意见"
                >
                  <MessageSquarePlus className="h-3 w-3" />
                </Button>
              </div>
            )}
            <Button size="sm" variant="outline" onClick={onSave}>
              <Save className="mr-1 h-3 w-3" />
              另存
            </Button>
            <Button size="sm" variant="outline" onClick={onRemove}>
              <Trash2 className="mr-1 h-3 w-3" />
              移除
            </Button>
          </div>
        </div>
        {recipe.description && (
          <p className="text-sm text-muted-foreground">{recipe.description}</p>
        )}
        {preferences && (
          <div className="mt-2 flex items-center gap-2 rounded-md bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 px-3 py-1.5 text-sm text-amber-800 dark:text-amber-200">
            <span className="shrink-0 text-xs font-medium">修改意见：</span>
            <span className="flex-1">{preferences}</span>
            <button
              onClick={() => onSetPreferences("")}
              className="shrink-0 rounded-full p-0.5 hover:bg-amber-200 dark:hover:bg-amber-800 transition-colors"
            >
              <XIcon className="h-3 w-3" />
            </button>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Ingredients as toggleable tags */}
        <div>
          <p className="text-xs font-medium text-muted-foreground mb-2">
            食材 ({recipe.ingredients.length} 种)
          </p>
          <div className="flex flex-wrap gap-1.5 items-center">
            {recipe.ingredients.map((ing, i) => (
              <span
                key={`${ing.name}-${i}`}
                className={`inline-flex items-center gap-0.5 rounded-full text-xs font-semibold px-2.5 py-0.5 group ${
                  ing.optional
                    ? "bg-secondary text-secondary-foreground"
                    : "bg-primary text-primary-foreground"
                }`}
              >
                <button onClick={() => onIngredientToggle(i)} className="flex items-center gap-0.5">
                  {ing.optional ? (
                    <XIcon className="h-3 w-3 opacity-50" />
                  ) : (
                    <Check className="h-3 w-3 opacity-50" />
                  )}
                  {editingIngIdx === i ? (
                    <span className="inline-flex items-center gap-0.5">
                      <Input
                        type="number"
                        min={1}
                        max={10000}
                        value={editAmount}
                        onChange={(e) => setEditAmount(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleConfirmEditAmount();
                          if (e.key === "Escape") setEditingIngIdx(null);
                        }}
                        onBlur={handleConfirmEditAmount}
                        className="h-5 w-16 px-1 text-xs text-foreground bg-background"
                        onClick={(e) => e.stopPropagation()}
                        autoFocus
                      />
                      <span>{ing.unit}</span>
                    </span>
                  ) : (
                    <span>
                      {ing.name} {ing.amount}
                      {ing.unit}
                    </span>
                  )}
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleStartEditAmount(i, ing.amount);
                  }}
                  className="opacity-60 hover:opacity-100 transition-opacity rounded-full p-0.5 sm:p-0.5 min-w-[20px] min-h-[20px] flex items-center justify-center"
                  title="编辑用量"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveIngredient(i);
                  }}
                  className="opacity-60 hover:opacity-100 transition-opacity rounded-full p-0.5 sm:p-0.5 min-w-[20px] min-h-[20px] flex items-center justify-center"
                  title="移除食材"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => setOpenAddDialog(true)}>
            <Plus className="mr-1 h-3 w-3" />
            添加食材
          </Button>
        </div>

        {/* Steps summary */}
        <div>
          <p className="text-xs font-medium text-muted-foreground mb-2">
            步骤 ({recipe.steps.length} 步，总计{" "}
            {recipe.steps.reduce((s, st) => s + st.durationSec, 0)} 秒)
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
                    <Badge variant="secondary" className="ml-1 text-[10px] px-1 py-0">
                      要人在
                    </Badge>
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

      <AddIngredientDialog
        open={openAddDialog}
        onOpenChange={setOpenAddDialog}
        ingredients={ingredients}
        onAdd={onAddIngredient}
        onSaveToLibrary={onSaveToLibrary}
      />

      {/* Preferences dialog */}
      <Dialog open={prefsOpen} onOpenChange={setPrefsOpen}>
        <DialogHeader>
          <DialogTitle>修改意见</DialogTitle>
          <DialogDescription>
            告诉 AI 你希望菜谱做什么改变，如“少放油”、“更辣一点”、“换一种做法”。
          </DialogDescription>
        </DialogHeader>
        <DialogContent>
          <textarea
            className="flex min-h-[80px] w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            placeholder="少放油、多放辣椒、不要太咸…"
            value={prefsDraft}
            onChange={(e) => setPrefsDraft(e.target.value)}
            rows={3}
          />
        </DialogContent>
        <DialogFooter>
          <Button variant="outline" onClick={() => setPrefsOpen(false)}>
            取消
          </Button>
          <Button
            onClick={() => {
              onSetPreferences(prefsDraft.trim());
              setPrefsOpen(false);
            }}
          >
            确认
          </Button>
        </DialogFooter>
      </Dialog>
    </Card>
  );
}

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec}秒`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m}分${s}秒` : `${m}分钟`;
}
