import { demoMode } from "@/demo-mode";
import { DemoMenu } from "@/demo/Menu";
import { useState, useEffect } from "react";
import { useTodayStore } from "@/stores/today";
import { ChefHat, Plus, Trash2, Play, CheckCircle, ArrowRight, Clock, Loader2 } from "lucide-react";
import { useResources, useDevices } from "@/hooks/queries/useResources";
import { useRecipes, useSaveRecipe } from "@/hooks/queries/useRecipes";
import { useIngredients } from "@/hooks/queries/useIngredients";
import { useTodaySession, useSavePlan, useUpdateSessionStatus } from "@/hooks/queries/useSessions";
import { useLlmSettings } from "@/hooks/queries/useAppSettings";
import { recipeApi, ApiRequestError } from "@/api/client";
import { schedule, SchedulerError } from "@smart-cooking/scheduler";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogContent,
  DialogFooter,
} from "@/components/ui/dialog";
import { RecipeSummary } from "@/components/RecipeSummary";
import { RecipeCard } from "@/components/RecipeCard";
import { CookGanttChart } from "@/components/GanttChart";
import { useToast } from "@/components/Toast";
import { getRecipeWithDetails } from "@/db/repositories/recipe.repo";
import { upsertIngredient } from "@/db/repositories/ingredient.repo";
import { newRecipeId } from "@/db/mappers";
import type { RecipeId, StepId, ResourceId, Step } from "@smart-cooking/shared-types";
import type { PlannedRecipe } from "@/db/session-snapshot";
import type { ParseRecipeOutput } from "@smart-cooking/recipe-schema";
import { localDate } from "@/lib/local-date";

function toSteps(drafts: ParseRecipeOutput["steps"], recipeId: RecipeId): Step[] {
  return drafts.map((step, index) => ({
    id: step.tempId as StepId,
    recipeId,
    orderIndex: index + 1,
    description: step.description,
    durationSec: step.durationSec,
    needsAttention: step.needsAttention,
    resources: step.resources.map(({ resourceId, count }) => ({
      resourceId: resourceId as ResourceId,
      count,
    })),
    dependsOn: step.dependsOn.map(({ stepId, tight }) => ({ stepId: stepId as StepId, tight })),
  }));
}

export function TodayPage() {
  const { toast } = useToast();
  const todayDate = useTodayStore((s) => s.date);
  const newPlan = useTodayStore((s) => s.newPlan);
  const isCurrentPlan = () => {
    const current = useTodayStore.getState();
    return (
      todayDate === localDate() &&
      current.date === todayDate &&
      current.generatedRecipes === generatedRecipes
    );
  };

  // ── Data ──
  const {
    data: resources = [],
    isPending: resLoading,
    isError: resourceError,
    isFetching: refreshingResources,
  } = useResources();
  const {
    data: devices = [],
    isPending: devicesLoading,
    isError: deviceError,
    isFetching: refreshingDevices,
  } = useDevices();
  const { data: savedRecipes = [], isPending: loadingRecipes } = useRecipes();
  const { data: ingredients = [] } = useIngredients();
  const { data: llmSettings } = useLlmSettings();
  const { data: todaySession, isPending: loadingSession } = useTodaySession(todayDate);
  const savePlan = useSavePlan();
  const saveToLibrary = useSaveRecipe();
  const updateStatus = useUpdateSessionStatus();
  // ── Persistent session state (Zustand) ──
  const phase = useTodayStore((s) => s.phase);
  const dishNames = useTodayStore((s) => s.dishNames);
  const selectedRecipeIds = useTodayStore((s) => s.selectedRecipeIds);
  const generatedRecipes = useTodayStore((s) => s.generatedRecipes);
  const preferencesMap = useTodayStore((s) => s.preferencesMap);
  const timeline = useTodayStore((s) => s.timeline);
  const totalDuration = useTodayStore((s) => s.totalDuration);
  const completedSteps = useTodayStore((s) => s.completedSteps);

  // ── Transient UI state (local) ──
  const [generating, setGenerating] = useState(false);
  const [regeneratingIdx, setRegeneratingIdx] = useState<number | null>(null);
  const planningBusy =
    generating || loadingSession || savePlan.isPending || regeneratingIdx !== null;

  // Save recipe dialog
  const [saveDialog, setSaveDialog] = useState(false);
  const [saveRecipe, setSaveRecipe] = useState<ParseRecipeOutput | null>(null);
  const [saveName, setSaveName] = useState("");
  const [duplicateDetected, setDuplicateDetected] = useState(false);

  // ── Effects ──
  // Restore from existing session
  useEffect(() => {
    if (todaySession?.recipes.length && phase === "input" && !newPlan && !generating) {
      useTodayStore.setState({
        generatedRecipes: todaySession.recipes,
        timeline: todaySession.schedule,
        totalDuration: todaySession.totalDurationSec,
        phase:
          todaySession.status === "planning"
            ? "schedule"
            : todaySession.status === "cooking"
              ? "execute"
              : "done",
      });
    }
  }, [todaySession, phase, newPlan, generating]);

  // ── Phase 1: Generate recipes ──
  const handleGenerateRecipes = async () => {
    const names = dishNames.filter((n) => n.trim());
    const selected = savedRecipes.filter((r) => selectedRecipeIds.includes(r.id));

    if (names.length === 0 && selected.length === 0) {
      toast("请输入至少一道菜名或选择已存菜谱", "destructive");
      return;
    }

    // Skip dish names and saved recipes already in generatedRecipes
    const existingDishNames = new Set(generatedRecipes.map((r) => r.dishName));
    const newNames = names.filter((n) => !existingDishNames.has(n.trim()));
    const newSelected = selected.filter((r) => !existingDishNames.has(r.dishName));

    if (newNames.length === 0 && newSelected.length === 0) {
      toast("所有菜名已生成过菜谱，无需重复生成", "destructive");
      return;
    }

    setGenerating(true);
    const results: PlannedRecipe[] = [];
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
        const stepIdToTempId = new Map(details.steps.map((step, i) => [step.id, `s${i + 1}`]));
        const steps = details.steps.map((step, i) => ({
          tempId: `s${i + 1}`,
          description: step.description,
          durationSec: step.durationSec,
          needsAttention: step.needsAttention,
          resources: step.resources,
          dependsOn: step.dependsOn.map(({ stepId, tight }) => ({
            stepId: stepIdToTempId.get(stepId) ?? stepId,
            tight,
          })),
        }));

        results.push({
          snapshotId: newRecipeId(),
          sourceRecipeId: recipe.id,
          recipeName: recipe.name,
          dishName: recipe.dishName,
          description: recipe.description,
          servings: recipe.servings,
          ingredients: details.ingredients.map((ri) => ({
            name: ri.ingredient.name,
            amount: ri.amount,
            unit: ri.unit,
            optional: ri.optional,
            category: ri.ingredient.category,
          })),
          steps,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "加载已存菜谱失败";
        toast(`"${recipe.name}": ${msg}`, "destructive");
      }
    }

    // Generate new recipes via LLM for typed dish names
    const resForLlm = resources.map((r) => ({
      resourceId: r.id,
      name: r.name,
      type: r.type,
    }));

    if (newNames.length && !navigator.onLine)
      toast("生成新菜谱需要联网，仍可选用已存菜谱", "destructive");
    for (const name of newNames) {
      if (!navigator.onLine) break;
      try {
        const result = await recipeApi.parse(llmConfig, {
          dishName: name.trim(),
          servings: 2,
          availableResources: resForLlm,
          availableIngredients: ingredients.map((i) => i.name),
        });
        results.push({ ...(result as ParseRecipeOutput), snapshotId: newRecipeId() });
      } catch (err) {
        const msg = err instanceof ApiRequestError ? err.message : "菜谱生成失败";
        toast(`"${name.trim()}": ${msg}`, "destructive");
      }
    }

    if (!isCurrentPlan()) {
      setGenerating(false);
      return;
    }
    // Preserve existing generated recipes, append new ones
    useTodayStore.setState({
      generatedRecipes: [...useTodayStore.getState().generatedRecipes, ...results],
    });
    setGenerating(false);
    if (results.length > 0) {
      useTodayStore.setState({ phase: "recipes" });
      if (!demoMode) toast(`成功生成 ${results.length} 道菜谱`);
    }
  };

  // ── Phase 2: Regenerate recipe ──
  const handleRegenerate = async (idx: number) => {
    if (!navigator.onLine) {
      toast("重新生成菜谱需要联网", "destructive");
      return;
    }
    setRegeneratingIdx(idx);
    const { snapshotId, sourceRecipeId, ...recipe } = generatedRecipes[idx];
    const llmConfig = {
      provider: (llmSettings?.provider as "deepseek" | "openai" | "claude") ?? "deepseek",
      model: llmSettings?.model,
      apiKey: llmSettings?.apiKey,
      baseUrl: llmSettings?.baseUrl,
    };
    const resForLlm = resources.map((r) => ({
      resourceId: r.id,
      name: r.name,
      type: r.type,
    }));

    const prefs = preferencesMap[idx];

    try {
      const result = await recipeApi.refine(llmConfig, {
        originalRecipe: recipe,
        adjustedIngredients: recipe.ingredients,
        preferences: prefs || undefined,
        availableResources: resForLlm,
      });
      if (!isCurrentPlan()) {
        setRegeneratingIdx(null);
        return;
      }
      const updated = [...generatedRecipes];
      updated[idx] = { ...(result as ParseRecipeOutput), snapshotId, sourceRecipeId };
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

  const handleAddIngredient = (
    recipeIdx: number,
    ingredient: ParseRecipeOutput["ingredients"][number],
  ) => {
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
    if (demoMode && prevRecipes.length === 1) useTodayStore.getState().startDraft();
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
  const handleGenerateSchedule = async () => {
    try {
      const resourcesSnapshot = { resources, devices };
      const result = schedule({
        recipes: generatedRecipes.map((r) => ({
          recipe: {
            id: r.snapshotId,
            name: r.recipeName,
            dishName: r.dishName,
            servings: r.servings,
            immutable: true,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
          steps: toSteps(r.steps, r.snapshotId),
        })),
        ...resourcesSnapshot,
      });

      if (result.warnings.length > 0) {
        result.warnings.forEach((w) => toast(w.kind));
      }

      const { timeline } = await savePlan.mutateAsync({
        date: todayDate,
        recipes: generatedRecipes,
        resourcesSnapshot,
        totalDurationSec: result.totalDurationSec,
        schedule: result.timeline,
      });
      if (!isCurrentPlan()) return;
      useTodayStore.setState({
        newPlan: false,
        timeline,
        totalDuration: result.totalDurationSec,
        phase: "schedule",
      });
    } catch (err) {
      if (err instanceof SchedulerError) {
        toast(`调度错误: ${err.code} - ${err.message}`, "destructive");
      } else {
        toast("调度生成失败", "destructive");
      }
    }
  };

  // ── Phase 4: Execute ──
  const changeStatus = async (status: "cooking" | "done") => {
    const id = timeline[0]?.sessionId;
    if (!id || id !== todaySession?.id) return;
    try {
      await updateStatus.mutateAsync({ id, status });
      if (!isCurrentPlan()) return;
      if (status === "cooking") useTodayStore.setState({ phase: "execute" });
      else {
        useTodayStore.setState({ phase: "done" });
        toast("烹饪完成！");
      }
    } catch {
      if (todayDate !== localDate()) {
        useTodayStore.getState().reset();
        toast("日期已变更，请从历史复制原计划");
      } else toast("烹饪状态保存失败，请重试", "destructive");
    }
  };

  const handleCompleteStep = (stepId: string) => {
    if (!isCurrentPlan()) return;
    useTodayStore.setState({
      completedSteps: new Set(useTodayStore.getState().completedSteps).add(stepId),
    });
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
      // Check for duplicate recipe name
      const existingNames = new Set(savedRecipes.map((r) => r.name));
      const finalName = saveName.trim();
      if (existingNames.has(finalName)) {
        // Warn user and pre-fill with a suffixed alternative
        let suffix = 2;
        while (existingNames.has(`${finalName} (${suffix})`)) {
          suffix++;
        }
        setSaveName(`${finalName} (${suffix})`);
        setDuplicateDetected(true);
        return;
      }

      await saveToLibrary.mutateAsync({ ...saveRecipe, recipeName: finalName });

      toast(`"${finalName}" 已保存到菜谱库`);
      setSaveDialog(false);
    } catch {
      toast("保存失败，请检查食材是否重复、所需资源是否存在", "destructive");
    }
  };

  // ── Build step info map for Gantt ──

  const stepInfoMap = new Map<
    string,
    { description: string; recipeName: string; needsAttention: boolean }
  >();
  generatedRecipes.forEach((r) => {
    r.steps.forEach((s) => {
      const info = {
        description: s.description,
        recipeName: r.recipeName,
        needsAttention: s.needsAttention,
      };
      stepInfoMap.set(`${r.snapshotId}::${s.tempId}`, info);
    });
  });

  // Sort timeline by startSec for execution
  const sortedTimeline = [...timeline].sort((a, b) => a.startSec - b.startSec);
  if (resourceError || deviceError) return <p role="alert">厨房资源或设备读取失败，请刷新重试。</p>;
  if (resLoading || devicesLoading || loadingSession || (demoMode && loadingRecipes))
    return <div className="text-muted-foreground">加载中...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">今日烹饪</h1>
        <Badge variant="secondary">
          {phase === "input" && "准备"}
          {phase === "recipes" && "菜谱"}
          {phase === "schedule" && "工序"}
          {phase === "execute" && "烹饪中"}
          {phase === "done" && "已完成"}
        </Badge>
      </div>

      {/* ── Phase 1: Input ── */}
      {demoMode && phase === "input" && (
        <DemoMenu recipes={savedRecipes} busy={planningBusy} onContinue={handleGenerateRecipes} />
      )}
      {!demoMode && (phase === "input" || phase === "recipes") && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <ChefHat className="h-4 w-4" />
              输入菜名
            </CardTitle>
            <CardDescription>输入今天想做的菜，或从菜谱库中选择。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {dishNames.map((name, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  aria-label={`菜名 ${i + 1}`}
                  placeholder={`菜名 ${i + 1}`}
                  value={name}
                  onChange={(e) => {
                    const updated = [...dishNames];
                    updated[i] = e.target.value;
                    useTodayStore.setState({ dishNames: updated });
                  }}
                />
                {dishNames.length > 1 && (
                  <Button
                    aria-label={`删除菜名 ${i + 1}`}
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      useTodayStore.setState({ dishNames: dishNames.filter((_, j) => j !== i) })
                    }
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                )}
              </div>
            ))}
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => useTodayStore.setState({ dishNames: [...dishNames, ""] })}
              >
                <Plus className="mr-1 h-3 w-3" />
                添加菜名
              </Button>
            </div>

            {savedRecipes.length > 0 && (
              <div className="pt-2 border-t">
                <p className="text-sm text-muted-foreground mb-2">从已存菜谱选择：</p>
                <div className="flex flex-wrap gap-2">
                  {savedRecipes.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => {
                        const prev = useTodayStore.getState().selectedRecipeIds;
                        useTodayStore.setState({
                          selectedRecipeIds: prev.includes(r.id)
                            ? prev.filter((id) => id !== r.id)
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

            <Button className="w-full mt-2" onClick={handleGenerateRecipes} disabled={planningBusy}>
              {generating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  生成菜谱中...
                </>
              ) : (
                "生成菜谱"
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* ── Phase 2: Recipe cards ── */}
      {phase !== "input" && generatedRecipes.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{demoMode ? "本餐菜谱" : "已生成菜谱"}</h2>
            {demoMode && phase === "recipes" && (
              <Button
                size="sm"
                variant="outline"
                disabled={planningBusy}
                onClick={() =>
                  useTodayStore.setState({
                    phase: "input",
                    generatedRecipes: [],
                    selectedRecipeIds: generatedRecipes.flatMap((r) =>
                      r.sourceRecipeId ? [r.sourceRecipeId] : [],
                    ),
                  })
                }
              >
                重新选菜
              </Button>
            )}
            {!demoMode && phase === "recipes" && (
              <Button
                onClick={handleGenerateSchedule}
                disabled={planningBusy || refreshingResources || refreshingDevices}
              >
                <ArrowRight className="mr-2 h-4 w-4" />
                生成烹饪工序
              </Button>
            )}
          </div>

          {demoMode && phase === "recipes" && (
            <Button
              className="w-full"
              onClick={handleGenerateSchedule}
              disabled={planningBusy || refreshingResources || refreshingDevices}
            >
              生成烹饪工序 <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          )}
          {generatedRecipes.map((recipe, i) =>
            phase !== "recipes" ? (
              <RecipeSummary key={recipe.snapshotId} recipe={recipe}>
                <Button size="sm" variant="outline" onClick={() => handleOpenSave(recipe)}>
                  另存
                </Button>
              </RecipeSummary>
            ) : (
              <fieldset key={recipe.snapshotId} disabled={planningBusy} className="min-w-0">
                <RecipeCard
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
                  onUpdateIngredientAmount={(ingIdx, amount) =>
                    handleUpdateIngredientAmount(i, ingIdx, amount)
                  }
                  ingredients={ingredients}
                  onSaveToLibrary={handleSaveToLibrary}
                />
              </fieldset>
            ),
          )}
        </div>
      )}

      {/* ── Phase 3: Schedule (Gantt chart) ── */}
      {(phase === "schedule" || phase === "execute" || phase === "done") && timeline.length > 0 && (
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
                <span id="cooking-steps-title">烹饪步骤清单</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ol aria-labelledby="cooking-steps-title" className="space-y-2">
                {sortedTimeline.map((s, i) => {
                  const stepKey = `${s.recipeId}::${s.stepId}`;
                  const info = stepInfoMap.get(stepKey);
                  const done = phase === "done" || completedSteps.has(stepKey);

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
                          size="sm"
                          variant="outline"
                          onClick={() => handleCompleteStep(stepKey)}
                        >
                          <CheckCircle className="mr-1 h-3 w-3" />
                          完成
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>

          {phase === "done" && (
            <Button className="w-full" onClick={() => useTodayStore.getState().startDraft()}>
              新建今日计划
            </Button>
          )}

          {phase === "schedule" && (
            <Button
              className="w-full"
              size="lg"
              disabled={todaySession?.id !== timeline[0].sessionId || updateStatus.isPending}
              onClick={() => changeStatus("cooking")}
            >
              <Play className="mr-2 h-5 w-5" />
              开始烹饪
            </Button>
          )}

          {phase === "execute" && (
            <Button
              className="w-full"
              size="lg"
              variant="default"
              disabled={todaySession?.id !== timeline[0].sessionId || updateStatus.isPending}
              onClick={() => changeStatus("done")}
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
          <DialogDescription>将生成的菜谱保存到菜谱库，方便以后复用。</DialogDescription>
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
                onChange={(e) => setSaveName(e.target.value)}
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
          <Button disabled={saveToLibrary.isPending} onClick={handleConfirmSave}>
            保存到菜谱库
          </Button>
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
