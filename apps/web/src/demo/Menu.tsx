import { Check, ArrowRight, CookingPot } from "lucide-react";
import type { Recipe } from "@smart-cooking/shared-types";
import { Button } from "@/components/ui/button";
import { useTodayStore } from "@/stores/today";
import { cn } from "@/lib/utils";

export function DemoMenu({
  recipes,
  busy,
  onContinue,
}: {
  recipes: Recipe[];
  busy: boolean;
  onContinue: () => void;
}) {
  const ids = useTodayStore((s) => s.selectedRecipeIds);
  const count = recipes.filter((r) => ids.includes(r.id)).length;
  return (
    <section className="space-y-5 rounded-2xl border bg-card p-5 shadow-sm md:p-7">
      <div className="space-y-2">
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <CookingPot className="h-6 w-6 text-primary" /> 试做一顿两菜一汤
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          一个人，两个灶头，三道菜怎么穿插着做？选好菜，再核对用量、生成工序。
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {recipes.map((recipe) => {
          const selected = ids.includes(recipe.id);
          return (
            <button
              key={recipe.id}
              disabled={busy}
              aria-pressed={selected}
              onClick={() =>
                useTodayStore.setState({
                  selectedRecipeIds: selected
                    ? ids.filter((id) => id !== recipe.id)
                    : [...ids, recipe.id],
                })
              }
              className={cn(
                "flex min-w-0 flex-col gap-2 rounded-xl border p-4 text-left transition-colors focus-visible:outline-primary",
                selected ? "border-primary bg-secondary/50" : "border-border hover:bg-muted",
              )}
            >
              <span className="flex w-full items-center justify-between gap-2 font-semibold">
                <span className="break-all">{recipe.name}</span>
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                    selected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-muted-foreground",
                  )}
                >
                  {selected && <Check className="h-3.5 w-3.5" />}
                </span>
              </span>
              <span className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                {recipe.description}
              </span>
            </button>
          );
        })}
      </div>
      {recipes.length === 0 && <p>菜谱库已清空，点击「重新体验」恢复示例。</p>}
      <Button className="w-full" disabled={busy || !count} onClick={onContinue}>
        {count ? `查看 ${count} 道菜谱` : "请选择菜谱"} <ArrowRight className="ml-2 h-4 w-4" />
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        使用示例菜谱，无需账号或模型密钥。可在「资源」里调整厨房配置。
      </p>
    </section>
  );
}
