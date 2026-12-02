import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, Search, Trash2, Eye, ArrowRight } from "lucide-react";
import {
  useRecipes,
  useRecipeWithDetails,
  useBatchDeleteRecipes,
} from "@/hooks/queries/useRecipes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogContent,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/components/Toast";
import type { RecipeId } from "@smart-cooking/shared-types";

export function RecipesPage() {
  const { data: recipes = [], isLoading } = useRecipes();
  const batchDelete = useBatchDeleteRecipes();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<RecipeId>>(new Set());
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);
  const [detailId, setDetailId] = useState<RecipeId | null>(null);

  const filtered = recipes.filter(
    (r) =>
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      r.dishName.toLowerCase().includes(search.toLowerCase()),
  );

  const toggleSelect = (id: RecipeId) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBatchDelete = async () => {
    if (selected.size === 0) return;
    await batchDelete.mutateAsync(Array.from(selected));
    setSelected(new Set());
    setConfirmBatchDelete(false);
    toast(`已删除 ${selected.size} 个菜谱`);
  };

  const handleImportToToday = (id: RecipeId) => {
    navigate("/today", { state: { importRecipeId: id } });
  };

  if (isLoading) return <div className="text-muted-foreground">加载中...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">菜谱库</h1>
        <Badge variant="secondary">{filtered.length} 个菜谱</Badge>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="搜索菜谱名称..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        {selected.size > 0 && (
          <Button variant="destructive" size="sm" onClick={() => setConfirmBatchDelete(true)}>
            <Trash2 className="mr-1 h-4 w-4" />
            删除 ({selected.size})
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <BookOpen className="mx-auto h-8 w-8 mb-2 opacity-50" />
            <p>
              {search ? "没有匹配的菜谱" : "暂无菜谱。在「今日烹饪」中生成的菜谱可保存到此处。"}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {filtered.map((r) => (
            <div
              key={r.id}
              className={`flex items-center gap-3 rounded-lg border px-4 py-3 transition-colors ${
                selected.has(r.id) ? "border-primary bg-primary/5" : ""
              }`}
              onClick={() => toggleSelect(r.id)}
            >
              <input
                type="checkbox"
                checked={selected.has(r.id)}
                onChange={() => toggleSelect(r.id)}
                className="h-4 w-4 shrink-0"
                onClick={(e) => e.stopPropagation()}
              />
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{r.name}</p>
                <p className="text-xs text-muted-foreground">
                  {r.dishName} · {r.servings}人份
                  {r.description && ` · ${r.description}`}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDetailId(r.id);
                  }}
                >
                  <Eye className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleImportToToday(r.id);
                  }}
                >
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {confirmBatchDelete && (
        <Dialog open={true} onOpenChange={() => setConfirmBatchDelete(false)}>
          <DialogHeader>
            <DialogTitle>确认删除</DialogTitle>
            <DialogDescription>
              确定要删除选中的 {selected.size} 个菜谱吗？此操作不可撤销。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmBatchDelete(false)}>
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={handleBatchDelete}
              disabled={batchDelete.isPending}
            >
              {batchDelete.isPending ? "删除中..." : "确认删除"}
            </Button>
          </DialogFooter>
        </Dialog>
      )}

      {/* Detail dialog */}
      {detailId && <RecipeDetailDialog id={detailId} onClose={() => setDetailId(null)} />}
    </div>
  );
}

function RecipeDetailDialog({ id, onClose }: { id: RecipeId; onClose: () => void }) {
  const { data: recipe, isLoading } = useRecipeWithDetails(id);

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogHeader>
        <DialogTitle>{recipe?.name ?? "加载中..."}</DialogTitle>
      </DialogHeader>
      <DialogContent>
        {isLoading ? (
          <div className="text-muted-foreground py-4">加载中...</div>
        ) : recipe ? (
          <div className="space-y-4 mt-2">
            <div className="flex gap-2 text-sm">
              <Badge variant="outline">{recipe.dishName}</Badge>
              <Badge variant="outline">{recipe.servings}人份</Badge>
              {recipe.immutable && <Badge variant="secondary">只读</Badge>}
            </div>
            {recipe.description && (
              <p className="text-sm text-muted-foreground">{recipe.description}</p>
            )}
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-2">
                食材 ({recipe.ingredients.length} 种)
              </p>
              <div className="flex flex-wrap gap-1">
                {recipe.ingredients.map((ri, i) => (
                  <Badge key={i} variant="outline">
                    {ri.ingredient.name} {ri.amount}
                    {ri.unit}
                  </Badge>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-2">
                步骤 ({recipe.steps.length})
              </p>
              <ol className="space-y-1 text-sm">
                {recipe.steps.map((s) => (
                  <li key={s.id} className="flex gap-2">
                    <span className="text-muted-foreground">{s.orderIndex + 1}.</span>
                    <span>{s.description}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        ) : null}
      </DialogContent>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          关闭
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
