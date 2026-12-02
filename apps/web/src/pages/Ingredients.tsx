import { useState } from "react";
import { ShoppingBasket, Plus, Trash2 } from "lucide-react";
import {
  useIngredients,
  useUpsertIngredient,
  useBatchDeleteIngredients,
} from "@/hooks/queries/useIngredients";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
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
import type { IngredientId, IngredientCategory } from "@smart-cooking/shared-types";

const CATEGORY_LABELS: Record<IngredientCategory, string> = {
  vegetable: "蔬菜",
  meat: "肉类",
  seafood: "海鲜",
  grain: "谷物",
  seasoning: "调料",
  dairy: "乳制品",
  fruit: "水果",
  other: "其他",
};
const CATEGORIES: IngredientCategory[] = [
  "vegetable",
  "meat",
  "seafood",
  "grain",
  "seasoning",
  "dairy",
  "fruit",
  "other",
];

export function IngredientsPage() {
  const { data: ingredients = [], isLoading } = useIngredients();
  const upsertIngredient = useUpsertIngredient();
  const batchDelete = useBatchDeleteIngredients();
  const { toast } = useToast();

  const [category, setCategory] = useState<string>("all");
  const [selected, setSelected] = useState<Set<IngredientId>>(new Set());
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [form, setForm] = useState({
    name: "",
    category: "other" as IngredientCategory,
    defaultUnit: "",
  });

  const filtered =
    category === "all" ? ingredients : ingredients.filter((i) => i.category === category);

  const toggleSelect = (id: IngredientId) => {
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
    setConfirmArchive(false);
    toast(`已归档 ${selected.size} 个食材`);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    await upsertIngredient.mutateAsync({
      name: form.name.trim(),
      category: form.category,
      defaultUnit: form.defaultUnit || undefined,
      archived: false,
    });
    setForm({ name: "", category: "other", defaultUnit: "" });
    setDialog(false);
    toast(`"${form.name.trim()}" 已添加`);
  };

  if (isLoading) return <div className="text-muted-foreground">加载中...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">食材库</h1>
        <div className="flex gap-2">
          {selected.size > 0 && (
            <Button variant="destructive" size="sm" onClick={() => setConfirmArchive(true)}>
              <Trash2 className="mr-1 h-4 w-4" />
              归档 ({selected.size})
            </Button>
          )}
          <Button size="sm" onClick={() => setDialog(true)}>
            <Plus className="mr-1 h-4 w-4" />
            添加食材
          </Button>
        </div>
      </div>

      {/* Category filter */}
      <div className="flex flex-wrap gap-1.5">
        <button onClick={() => setCategory("all")}>
          <Badge variant={category === "all" ? "default" : "outline"} className="cursor-pointer">
            全部 ({ingredients.length})
          </Badge>
        </button>
        {CATEGORIES.map((c) => {
          const count = ingredients.filter((i) => i.category === c).length;
          if (count === 0) return null;
          return (
            <button key={c} onClick={() => setCategory(c)}>
              <Badge variant={category === c ? "default" : "outline"} className="cursor-pointer">
                {CATEGORY_LABELS[c]} ({count})
              </Badge>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <ShoppingBasket className="mx-auto h-8 w-8 mb-2 opacity-50" />
            <p>
              {category !== "all" ? "该分类暂无食材" : "暂无食材。生成的菜谱中的食材会自动收录。"}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-1">
          {filtered.map((i) => (
            <div
              key={i.id}
              className={`flex items-center gap-3 rounded-lg border px-3 py-2 transition-colors ${
                selected.has(i.id) ? "border-primary bg-primary/5" : ""
              } ${i.archived ? "opacity-50" : ""}`}
              onClick={() => toggleSelect(i.id)}
            >
              <input
                type="checkbox"
                checked={selected.has(i.id)}
                onChange={() => toggleSelect(i.id)}
                className="h-4 w-4 shrink-0"
                onClick={(e) => e.stopPropagation()}
              />
              <div className="flex-1 min-w-0">
                <span className="font-medium text-sm">{i.name}</span>
                {i.defaultUnit && (
                  <span className="text-xs text-muted-foreground ml-1">({i.defaultUnit})</span>
                )}
              </div>
              <Badge variant="outline" className="text-xs">
                {CATEGORY_LABELS[i.category]}
              </Badge>
              <span className="text-xs text-muted-foreground">用过 {i.usageCount} 次</span>
            </div>
          ))}
        </div>
      )}

      {/* Archive confirmation dialog */}
      {confirmArchive && (
        <Dialog open={true} onOpenChange={() => setConfirmArchive(false)}>
          <DialogHeader>
            <DialogTitle>确认归档</DialogTitle>
            <DialogDescription>
              确定要归档选中的 {selected.size} 个食材吗？归档后可在数据库中恢复。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmArchive(false)}>
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={handleBatchDelete}
              disabled={batchDelete.isPending}
            >
              {batchDelete.isPending ? "归档中..." : "确认归档"}
            </Button>
          </DialogFooter>
        </Dialog>
      )}

      {/* Add ingredient dialog */}
      <Dialog open={dialog} onOpenChange={setDialog}>
        <form onSubmit={handleAdd}>
          <DialogHeader>
            <DialogTitle>添加食材</DialogTitle>
            <DialogDescription>手动添加一个新的食材条目。</DialogDescription>
          </DialogHeader>
          <DialogContent>
            <div className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="ing-name">名称</Label>
                <Input
                  id="ing-name"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="例如：五花肉"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ing-cat">分类</Label>
                <Select
                  id="ing-cat"
                  value={form.category}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, category: e.target.value as IngredientCategory }))
                  }
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="ing-unit">默认单位（可选）</Label>
                <Input
                  id="ing-unit"
                  value={form.defaultUnit}
                  onChange={(e) => setForm((p) => ({ ...p, defaultUnit: e.target.value }))}
                  placeholder="例如：克"
                />
              </div>
            </div>
          </DialogContent>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialog(false)}>
              取消
            </Button>
            <Button type="submit" disabled={upsertIngredient.isPending}>
              添加
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}
