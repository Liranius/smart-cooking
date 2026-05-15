import { useState, useEffect } from "react";
import { useTodayStore } from "@/stores/today";
import {
  ChefHat, Plus, Trash2, Play, CheckCircle, ArrowRight,
  Clock, Loader2,
} from "lucide-react";
import { useResources } from "@/hooks/queries/useResources";
import { useRecipes } from "@/hooks/queries/useRecipes";
import { useIngredients } from "@/hooks/queries/useIngredients";
import { useTodaySession, useCreateSession, useUpdateSession, useUpdateSessionStatus } from "@/hooks/queries/useSessions";
import { useLlmSettings } from "@/hooks/queries/useAppSettings";
import { recipeApi, ApiRequestError } from "@/api/client";
import { schedule, SchedulerError } from "@smart-cooking/scheduler";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { RecipeCard } from "@/components/RecipeCard";
import { CookGanttChart } from "@/components/GanttChart";
import { useToast } from "@/components/Toast";
import {
  insertRecipe, insertRecipeIngredients, insertSteps,
  getRecipeWithDetails,
} from "@/db/repositories/recipe.repo";
import { upsertIngredient } from "@/db/repositories/ingredient.repo";
import { newRecipeId, newStepId } from "@/db/mappers";
import type {
  Device,
  RecipeId, StepId, ResourceId, StepDependency,
  IngredientId,
} from "@smart-cooking/shared-types";
import type { ParseRecipeOutput } from "@smart-cooking/recipe-schema";

type Phase = "input" | "recipes" | "schedule" | "execute";

const todayDate = new Date().toISOString().slice(0, 10);

export function TodayPage() {
  const { toast } = useToast();

  // ── Data ──
  const { data: resources = [], isLoading: resLoading } = useResources();
  const { data: savedRecipes = [] } = useRecipes();
  const { data: ingredients = [] } = useIngredients();
  const { data: llmSettings } = useLlmSettings();
  const { data: todaySession } = useTodaySession(todayDate);
  const createSession = useCreateSession();
  const updateSession = useUpdateSession();
  const updateStatus = useUpdateSessionStatus();
  // ── Persistent session state (Zustand) ──
  const phase = useTodayStore(s => s.phase);
  const dishNames = useTodayStore(s => s.dishNames);
  const selectedRecipeIds = useTodayStore(s => s.selectedRecipeIds);
  const generatedRecipes = useTodayStore(s => s.generatedRecipes);
  const preferencesMap = useTodayStore(s => s.preferencesMap);
  const timeline = useTodayStore(s => s.timeline);
  const totalDuration = useTodayStore(s => s.totalDuration);
  const completedSteps = useTodayStore(s => s.completedSteps);

  // ── Transient UI state (local) ──
  const [generating, setGenerating] = useState(false);
  const [regeneratingIdx, setRegeneratingIdx] = useState<number | null>(null);

  // Save recipe dialog
  const [saveDialog, setSaveDialog] = useState(false);
  const [saveRecipe, setSaveRecipe] = useState<ParseRecipeOutput | null>(null);
  const [saveName, setSaveName] = useState("");
  const [duplicateDetected, setDuplicateDetected] = useState(false);

  // ── Effects ──
  // Restore from existing session
  useEffect(() => {
    if (todaySession && generatedRecipes.length === 0) {
      if (todaySession.schedule.length > 0) {
        useTodayStore.setState({ timeline: todaySession.schedule });
        useTodayStore.setState({ totalDuration: todaySession.totalDurationSec });
        useTodayStore.setState({ phase: todaySession.status === "done" ? "schedule" : "execute" });
      }
      if (todaySession.status === "cooking" || todaySession.status === "done") {
        useTodayStore.setState({ phase: "execute" });
      }
    }
  }, [todaySession, generatedRecipes.length]);

  // ── Phase 1: Generate recipes ──
  const handleGenerateRecipes = async () => {
    const names = dishNames.filter(n => n.trim());
    const selected = savedRecipes.filter(r => selectedRecipeIds.includes(r.id));

    if (names.length === 0 && selected.length === 0) {
      toast("请输入至少一道菜名或选择已存菜谱", "destructive");
      return;
    }

    // Skip dish names and saved recipes already in generatedRecipes
    const existingDishNames = new Set(generatedRecipes.map(r => r.dishName));
    const newNames = names.filter(n => !existingDishNames.has(n.trim()));
    const newSelected = selected.filter(r => !existingDishNames.has(r.dishName));

    if (newNames.length === 0 && newSelected.length === 0) {
      toast("所有菜名已生成过菜谱，无需重复生成", "destructive");
      return;
    }

    setGenerating(true);
    const results: ParseRecipeOutput[] = [];
    const llmConfig = {
      provider: (llmSettings?.provider as "deepseek" | "openai" | "claude") ?? "deepseek",
      model: llmSettings?.model,
      apiKey: llmSettings?.apiKey,
      baseUrl: llmSettings?.baseUrl,
    };

    // Load saved recipes and convert to ParseRecipeOutput
    for (const recipe of newSelected) {
      try {
        const details = await getRecipeWithDetails(recipe.id);
        if (!details) continue;

        // Map real step IDs to tempIds (s1, s2, ...)
        const stepIdToTempId = new Map<string, string>();
        const steps = details.steps.map((step, idx) => {
          const tempId = `s${idx + 1}`;
          stepIdToTempId.set(step.id, tempId);
          return {
            tempId,
            description: step.description,
            durationSec: step.durationSec,
            needsAttention: step.needsAttention,
            resources: step.resources,
            dependsOn: step.dependsOn,
          };
        });

        // Remap dependsOn from real step IDs to tempIds
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        for (const step of steps as any[]) {
          step.dependsOn = step.dependsOn.map((dep: { stepId: string; tight: boolean }) => ({
            stepId: stepIdToTempId.get(dep.stepId) ?? dep.stepId,
            tight: dep.tight,
          }));
        }

        results.push({
          recipeName: recipe.name,
          dishName: recipe.dishName,
          description: recipe.description,
          servings: recipe.servings,
          ingredients: details.ingredients.map(ri => ({
            name: ri.ingredient.name,
            amount: ri.amount,
            unit: ri.unit,
            optional: ri.optional,
            category: ri.ingredient.category,
          })),
          steps,
        } as ParseRecipeOutput);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "加载已存菜谱失败";
        toast(`"${recipe.name}": ${msg}`, "destructive");
      }
    }

    // Generate new recipes via LLM for typed dish names
    const resForLlm = resources.map(r => ({
      resourceId: r.id,
      name: r.name,
      type: r.type,
    }));

    for (const name of newNames) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await recipeApi.parse(llmConfig, {
          dishName: name.trim(),
          servings: 2,
          availableResources: resForLlm,
          availableIngredients: ingredients.map(i => i.name),
        });
        results.push(result as ParseRecipeOutput);
      } catch (err) {
        const msg = err instanceof ApiRequestError ? err.message : "菜谱生成失败";
        toast(`"${name.trim()}": ${msg}`, "destructive");
      }
    }

    // Preserve existing generated recipes, append new ones
    useTodayStore.setState({ generatedRecipes: [...useTodayStore.getState().generatedRecipes, ...results] });
    setGenerating(false);
    if (results.length > 0) {
      useTodayStore.setState({ phase: "recipes" });
      // Auto-create session
      if (!todaySession) {
        const snapshot = {
          resources: [...resources],
          devices: [] as Device[],
        };
        createSession.mutate({
          date: todayDate,
          resourcesSnapshot: snapshot,
          recipeIds: [],
        });
      }
      toast(`成功生成 ${results.length} 道菜谱`);
    }
  };

  // ── Phase 2: Regenerate recipe ──
  const handleRegenerate = async (idx: number) => {
    setRegeneratingIdx(idx);
    const recipe = generatedRecipes[idx];
    const llmConfig = {
      provider: (llmSettings?.provider as "deepseek" | "openai" | "claude") ?? "deepseek",
      model: llmSettings?.model,
      apiKey: llmSettings?.apiKey,
      baseUrl: llmSettings?.baseUrl,
    };
    const resForLlm = resources.map(r => ({
      resourceId: r.id, name: r.name, type: r.type,
    }));

    const prefs = preferencesMap[idx];

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await recipeApi.refine(llmConfig, {
        originalRecipe: recipe,
        adjustedIngredients: recipe.ingredients,
        preferences: prefs || undefined,
        availableResources: resForLlm,
      });
      const updated = [...generatedRecipes];
      updated[idx] = result as ParseRecipeOutput;
      useTodayStore.setState({ generatedRecipes: updated });
      toast(`${recipe.recipeName} 已重新生成`);
    } catch (err) {
      const msg = err instanceof ApiRequestError ? err.message : "重新生成失败";
      toast(msg, "destructive");
    }
    setRegeneratingIdx(null);
  };

  // ── Phase 2: Ingredient CRUD ──
  const handleIngredientToggle = (recipeIdx: number, ingIdx: number) => {
    const updated = [...generatedRecipes];
    const recipe = { ...updated[recipeIdx] };
    const ingredients = [...recipe.ingredients];
    ingredients[ingIdx] = { ...ingredients[ingIdx], optional: !ingredients[ingIdx].optional };
    recipe.ingredients = ingredients;
    updated[recipeIdx] = recipe;
    useTodayStore.setState({ generatedRecipes: updated });
  };

  const handleAddIngredient = (recipeIdx: number, ingredient: ParseRecipeOutput["ingredients"][number]) => {
    const updated = [...generatedRecipes];
    const recipe = { ...updated[recipeIdx] };
    recipe.ingredients = [...recipe.ingredients, ingredient];
    updated[recipeIdx] = recipe;
    useTodayStore.setState({ generatedRecipes: updated });
  };

  const handleRemoveIngredient = (recipeIdx: number, ingIdx: number) => {
    const updated = [...generatedRecipes];
    const recipe = { ...updated[recipeIdx] };
    recipe.ingredients = recipe.ingredients.filter((_, i) => i !== ingIdx);
    updated[recipeIdx] = recipe;
    useTodayStore.setState({ generatedRecipes: updated });
  };

  const handleUpdateIngredientAmount = (recipeIdx: number, ingIdx: number, amount: number) => {
    const updated = [...generatedRecipes];
    const recipe = { ...updated[recipeIdx] };
    const ingredients = [...recipe.ingredients];
    ingredients[ingIdx] = { ...ingredients[ingIdx], amount };
    recipe.ingredients = ingredients;
    updated[recipeIdx] = recipe;
    useTodayStore.setState({ generatedRecipes: updated });
  };

  // ── Phase 2: Set regeneration preferences ──
  const handleSetPreferences = (idx: number, prefs: string) => {
    const prev = useTodayStore.getState().preferencesMap;
    if (prefs) {
      useTodayStore.setState({ preferencesMap: { ...prev, [idx]: prefs } });
    } else {
      const next = { ...prev };
      delete next[idx];
      useTodayStore.setState({ preferencesMap: next });
    }
  };

  // ── Phase 2: Remove a generated recipe ──
  const handleRemoveRecipe = (idx: number) => {
    const prevRecipes = useTodayStore.getState().generatedRecipes;
    const prevPrefs = useTodayStore.getState().preferencesMap;
    useTodayStore.setState({ generatedRecipes: prevRecipes.filter((_, i) => i !== idx) });
    // Shift preferences keys for items after the removed index
    const result: Record<number, string> = {};
    for (const [k, v] of Object.entries(prevPrefs)) {
      const key = Number(k);
      if (key !== idx) {
        result[key > idx ? key - 1 : key] = v;
      }
    }
    useTodayStore.setState({ preferencesMap: result });
  };

  const handleSaveToLibrary = async (ingredient: ParseRecipeOutput["ingredients"][number]) => {
    await upsertIngredient({
      name: ingredient.name,
      defaultUnit: ingredient.unit,
      category: ingredient.category as Parameters<typeof upsertIngredient>[0]["category"],
      archived: false,
    });
  };

  // ── Phase 3: Generate schedule ──
  const handleGenerateSchedule = () => {
    try {
      const result = schedule({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        recipes: generatedRecipes.map(r => ({
          recipe: {
            id: r.dishName as RecipeId,
            name: r.recipeName,
            dishName: r.dishName,
            servings: r.servings,
            immutable: true,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          steps: r.steps.map((s: any) => ({
            id: s.tempId as StepId,
            recipeId: r.dishName as RecipeId,
            orderIndex: parseInt(s.tempId.slice(1)),
            description: s.description,
            durationSec: s.durationSec,
            needsAttention: s.needsAttention,
            resources: (s.resources as Array<{ resourceId: string; count: number }>).map(sr => ({
              resourceId: sr.resourceId as ResourceId,
              count: sr.count,
            })),
            dependsOn: s.dependsOn as StepDependency[],
          })),
        })),
        resources,
        devices: [],
      });

      useTodayStore.setState({ timeline: result.timeline });
      useTodayStore.setState({ totalDuration: result.totalDurationSec });

      if (result.warnings.length > 0) {
        result.warnings.forEach(w => toast(w.kind));
      }

      useTodayStore.setState({ phase: "schedule" });

      // Update session
      if (todaySession) {
        updateSession.mutate({
          id: todaySession.id,
          updates: {
            totalDurationSec: result.totalDurationSec,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            schedule: result.timeline.map(s => ({
              id: s.id,
              sessionId: todaySession.id,
              stepId: s.stepId,
              recipeId: s.recipeId,
              startSec: s.startSec,
              endSec: s.endSec,
            })),
          },
        });
      }
    } catch (err) {
      if (err instanceof SchedulerError) {
        toast(`调度错误: ${err.code} - ${err.message}`, "destructive");
      } else {
        toast("调度生成失败", "destructive");
      }
    }
  };

  // ── Phase 4: Execute ──
  const handleStartCooking = () => {
    useTodayStore.setState({ phase: "execute" });
    if (todaySession) {
      updateStatus.mutate({ id: todaySession.id, status: "cooking" });
    }
  };

  const handleCompleteStep = (stepId: string) => {
    useTodayStore.setState({ completedSteps: new Set(useTodayStore.getState().completedSteps).add(stepId) });
  };

  const handleFinish = () => {
    if (todaySession) {
      updateStatus.mutate({ id: todaySession.id, status: "done" });
    }
    toast("烹饪完成！");
  };

  // ── Save recipe to cookbook ──
  const handleOpenSave = (recipe: ParseRecipeOutput) => {
    setSaveRecipe(recipe);
    setSaveName(recipe.recipeName);
    setDuplicateDetected(false);
    setSaveDialog(true);
  };

  const handleConfirmSave = async () => {
    if (!saveRecipe || !saveName.trim()) return;
    try {
      const recipeId = newRecipeId();

      // Upsert ingredients and capture their real IDs
      const ingIdByName = new Map<string, IngredientId>();
      for (const ing of saveRecipe.ingredients) {
        const saved = await upsertIngredient({
          name: ing.name,
          defaultUnit: ing.unit,
          category: ing.category as Parameters<typeof upsertIngredient>[0]["category"],
          archived: false,
        });
        ingIdByName.set(ing.name, saved.id);
      }

      // Check for duplicate recipe name
      const existingNames = new Set(savedRecipes.map(r => r.name));
      let finalName = saveName.trim();
      if (!duplicateDetected && existingNames.has(finalName)) {
        // Warn user and pre-fill with a suffixed alternative
        let suffix = 2;
        while (existingNames.has(`${finalName} (${suffix})`)) {
          suffix++;
        }
        setSaveName(`${finalName} (${suffix})`);
        setDuplicateDetected(true);
        return;
      }

      // Save recipe
      await insertRecipe({
        id: recipeId,
        name: finalName,
        dishName: saveRecipe.dishName,
        description: saveRecipe.description,
        servings: saveRecipe.servings,
      });

      // Save ingredients mapping using IDs from upserts
      const recipeIngredients = saveRecipe.ingredients.map(i => ({
        recipeId,
        ingredientId: ingIdByName.get(i.name) ?? "unknown" as IngredientId,
        amount: i.amount,
        unit: i.unit,
        optional: i.optional,
      }));
      await insertRecipeIngredients(recipeId, recipeIngredients);

      // Save steps
      const stepIdMap = new Map<string, StepId>();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const steps = saveRecipe.steps.map((s: any) => {
        const id = newStepId();
        stepIdMap.set(s.tempId, id);
        return {
          id,
          recipeId,
          orderIndex: parseInt(s.tempId.slice(1)),
          description: s.description,
          durationSec: s.durationSec,
          needsAttention: s.needsAttention,
          resources: (s.resources as Array<{ resourceId: string; count: number }>).map(r => ({
            resourceId: r.resourceId as ResourceId,
            count: r.count,
          })),
          dependsOn: (s.dependsOn as Array<{ stepId: string; tight: boolean }>).map(d => ({
            stepId: stepIdMap.get(d.stepId) ?? (d.stepId as StepId),
            tight: d.tight,
          })),
        };
      });
      await insertSteps(recipeId, steps);

      toast(`"${finalName}" 已保存到菜谱库`);
      setSaveDialog(false);
    } catch {
      toast("保存失败", "destructive");
    }
  };

  // ── Build step info map for Gantt ──
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const stepInfoMap = new Map<string, { description: string; recipeName: string; needsAttention: boolean }>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  generatedRecipes.forEach((r: any) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    r.steps.forEach((s: any) => {
      const info = {
        description: s.description,
        recipeName: r.recipeName,
        needsAttention: s.needsAttention,
      };
      stepInfoMap.set(`${r.dishName}::${s.tempId}`, info);
      // Fallback: support old-format stepIds from pre-existing sessions
      // without overwriting composite keys from other recipes
      if (!stepInfoMap.has(s.tempId)) {
        stepInfoMap.set(s.tempId, info);
      }
    });
  });

  // Sort timeline by startSec for execution
  const sortedTimeline = [...timeline].sort((a, b) => a.startSec - b.startSec);
if (resLoading) return <div className="text-muted-foreground">加载中...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">今日烹饪</h1>
        <Badge variant="secondary">
          {phase === "input" && "准备"}
          {phase === "recipes" && "菜谱"}
          {phase === "schedule" && "工序"}
          {phase === "execute" && "烹饪中"}
        </Badge>
      </div>

      {/* ── Phase 1: Input ── */}
      {(phase === "input" || phase === "recipes") && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <ChefHat className="h-4 w-4" />
              输入菜名
            </CardTitle>
            <CardDescription>
              输入今天想做的菜，或从菜谱库中选择。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {dishNames.map((name, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  placeholder={`菜名 ${i + 1}`}
                  value={name}
                  onChange={e => {
                    const updated = [...dishNames];
                    updated[i] = e.target.value;
                    useTodayStore.setState({ dishNames: updated });
                  }}
                />
                {dishNames.length > 1 && (
                  <Button
                    variant="ghost" size="icon"
                    onClick={() => useTodayStore.setState({ dishNames: dishNames.filter((_, j) => j !== i) })}
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                )}
              </div>
            ))}
            <div className="flex gap-2">
              <Button
                variant="outline" size="sm"
                onClick={() => useTodayStore.setState({ dishNames: [...dishNames, ""] })}
              >
                <Plus className="mr-1 h-3 w-3" />添加菜名
              </Button>
            </div>

            {savedRecipes.length > 0 && (
              <div className="pt-2 border-t">
                <p className="text-sm text-muted-foreground mb-2">从已存菜谱选择：</p>
                <div className="flex flex-wrap gap-2">
                  {savedRecipes.map(r => (
                    <button
                      key={r.id}
                      onClick={() => {
                        const prev = useTodayStore.getState().selectedRecipeIds;
                        useTodayStore.setState({
                          selectedRecipeIds: prev.includes(r.id)
                            ? prev.filter(id => id !== r.id)
                            : [...prev, r.id],
                        });
                      }}
                    >
                      <Badge
                        variant={selectedRecipeIds.includes(r.id) ? "default" : "outline"}
                        className="cursor-pointer"
                      >
                        {r.name}
                      </Badge>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <Button
              className="w-full mt-2"
              onClick={handleGenerateRecipes}
              disabled={generating}
            >
              {generating ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" />生成菜谱中...</>
              ) : (
                "生成菜谱"
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* ── Phase 2: Recipe cards ── */}
      {(phase === "recipes" || phase === "schedule" || phase === "execute") && generatedRecipes.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">已生成菜谱</h2>
            {phase === "recipes" && (
              <Button onClick={handleGenerateSchedule}>
                <ArrowRight className="mr-2 h-4 w-4" />生成烹饪工序
              </Button>
            )}
          </div>

          {generatedRecipes.map((recipe, i) => (
            <RecipeCard
              key={i}
              recipe={recipe}
              index={i}
              preferences={preferencesMap[i] || ""}
              onSetPreferences={(prefs) => handleSetPreferences(i, prefs)}
              onIngredientToggle={(ingIdx) => handleIngredientToggle(i, ingIdx)}
              onRegenerate={() => handleRegenerate(i)}
              onSave={() => handleOpenSave(recipe)}
              onRemove={() => handleRemoveRecipe(i)}
              isRegenerating={regeneratingIdx === i}
              onAddIngredient={(ingredient) => handleAddIngredient(i, ingredient)}
              onRemoveIngredient={(ingIdx) => handleRemoveIngredient(i, ingIdx)}
              onUpdateIngredientAmount={(ingIdx, amount) => handleUpdateIngredientAmount(i, ingIdx, amount)}
              ingredients={ingredients}
              onSaveToLibrary={handleSaveToLibrary}
            />
          ))}
        </div>
      )}

      {/* ── Phase 3: Schedule (Gantt chart) ── */}
      {(phase === "schedule" || phase === "execute") && timeline.length > 0 && (
        <div className="space-y-4">
          <CookGanttChart
            timeline={timeline}
            totalDurationSec={totalDuration}
            steps={stepInfoMap}
          />

          {/* Step list */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="h-4 w-4" />
                烹饪步骤清单
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="space-y-2">
                {sortedTimeline.map((s, i) => {
                  const stepKey = `${s.recipeId}::${s.stepId}`;
                  const info = stepInfoMap.get(stepKey);
                  const done = completedSteps.has(stepKey);

                  return (
                    <li
                      key={s.id}
                      className={`flex items-center gap-3 rounded-md border px-3 py-2 ${done ? "opacity-50" : ""}`}
                    >
                      <span className="text-sm text-muted-foreground tabular-nums w-6">
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm ${done ? "line-through" : ""}`}>
                          {info?.description ?? s.stepId}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {info?.recipeName} · {formatDuration(s.endSec - s.startSec)}
                          {info?.needsAttention && " · 要人在"}
                        </p>
                      </div>
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatMinSec(s.startSec)} - {formatMinSec(s.endSec)}
                      </span>
                      {phase === "execute" && !done && (
                        <Button
                          size="sm" variant="outline"
                          onClick={() => handleCompleteStep(stepKey)}
                        >
                          <CheckCircle className="mr-1 h-3 w-3" />完成
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>

          {phase === "schedule" && (
            <Button className="w-full" size="lg" onClick={handleStartCooking}>
              <Play className="mr-2 h-5 w-5" />开始烹饪
            </Button>
          )}

          {phase === "execute" && (
            <Button
              className="w-full" size="lg" variant="default"
              onClick={handleFinish}
            >
              烹饪完成
            </Button>
          )}
        </div>
      )}

      {/* ── Save recipe dialog ── */}
      <Dialog open={saveDialog} onOpenChange={setSaveDialog}>
        <DialogHeader>
          <DialogTitle>另存为菜谱</DialogTitle>
          <DialogDescription>
            将生成的菜谱保存到菜谱库，方便以后复用。
          </DialogDescription>
        </DialogHeader>
        <DialogContent>
          <div className="space-y-4 mt-4">
            {duplicateDetected && (
              <div className="rounded-md border border-yellow-400 bg-yellow-50 px-3 py-2 text-sm text-yellow-800 dark:border-yellow-600 dark:bg-yellow-950 dark:text-yellow-300">
                菜谱名称已存在，请修改名称后重新保存。
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="save-name">菜谱名称</Label>
              <Input
                id="save-name"
                value={saveName}
                onChange={e => setSaveName(e.target.value)}
                placeholder="花菜炒肉（经典）"
              />
            </div>
            {saveRecipe && (
              <div className="text-sm text-muted-foreground">
                {saveRecipe.ingredients.length} 种食材 · {saveRecipe.steps.length} 个步骤
              </div>
            )}
          </div>
        </DialogContent>
        <DialogFooter>
          <Button variant="outline" onClick={() => setSaveDialog(false)}>
            取消
          </Button>
          <Button onClick={handleConfirmSave}>保存到菜谱库</Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}时${m}分`;
  if (m > 0) return `${m}分钟`;
  return `${sec}秒`;
}

function formatMinSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
