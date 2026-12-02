import { useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogContent,
  DialogFooter,
} from "@/components/ui/dialog";
import type { Ingredient, IngredientCategory } from "@smart-cooking/shared-types";
import type { IngredientDraft } from "@smart-cooking/recipe-schema";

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

interface AddIngredientDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ingredients: Ingredient[];
  onAdd: (ingredient: IngredientDraft) => void;
  onSaveToLibrary: (ingredient: IngredientDraft) => Promise<void>;
}

export function AddIngredientDialog({
  open,
  onOpenChange,
  ingredients,
  onAdd,
  onSaveToLibrary,
}: AddIngredientDialogProps) {
  const [mode, setMode] = useState<string>("library");

  // Library mode state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIngredient, setSelectedIngredient] = useState<Ingredient | null>(null);
  const [libAmount, setLibAmount] = useState("");
  const [libUnit, setLibUnit] = useState("");

  // Manual mode state
  const [manName, setManName] = useState("");
  const [manAmount, setManAmount] = useState("");
  const [manUnit, setManUnit] = useState("");
  const [manCategory, setManCategory] = useState<IngredientCategory>("other");

  // Shared state
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setSearchQuery("");
    setSelectedIngredient(null);
    setLibAmount("");
    setLibUnit("");
    setManName("");
    setManAmount("");
    setManUnit("");
    setManCategory("other");
    setError(null);
  };

  const handleClose = (open: boolean) => {
    if (!open) reset();
    onOpenChange(open);
  };

  const filtered = ingredients.filter(
    (i) => !i.archived && i.name.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const handleSelectIngredient = (ing: Ingredient) => {
    setSelectedIngredient(ing);
    setLibAmount("");
    setLibUnit(ing.defaultUnit ?? "");
  };

  // Library mode: submit
  const handleLibrarySubmit = () => {
    if (!selectedIngredient) return;
    const amount = Number(libAmount);
    if (isNaN(amount) || amount <= 0) {
      setError("请输入有效数量");
      return;
    }
    onAdd({
      name: selectedIngredient.name,
      amount,
      unit: libUnit || selectedIngredient.defaultUnit || "",
      optional: false,
      category: selectedIngredient.category,
    });
    reset();
    onOpenChange(false);
  };

  // Manual mode: submit
  const handleManualSubmit = async () => {
    const trimmedName = manName.trim();
    const amount = Number(manAmount);
    if (!trimmedName) {
      setError("请输入名称");
      return;
    }
    if (isNaN(amount) || amount <= 0 || amount > 10000) {
      setError("请输入有效数量 (1-10000)");
      return;
    }
    if (!manUnit.trim()) {
      setError("请输入单位");
      return;
    }

    setSaving(true);
    setError(null);
    const draft: IngredientDraft = {
      name: trimmedName,
      amount,
      unit: manUnit.trim(),
      optional: false,
      category: manCategory,
    };
    try {
      await onSaveToLibrary(draft);
      onAdd(draft);
      reset();
      onOpenChange(false);
    } catch {
      setError("保存到食材库失败，请重试");
    }
    setSaving(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogHeader>
        <DialogTitle>添加食材</DialogTitle>
        <DialogDescription>从食材库选择或手动输入新食材。</DialogDescription>
      </DialogHeader>
      <DialogContent>
        <Tabs value={mode} onValueChange={setMode}>
          <TabsList className="w-full">
            <TabsTrigger value="library" className="flex-1">
              从食材库选择
            </TabsTrigger>
            <TabsTrigger value="manual" className="flex-1">
              手动输入
            </TabsTrigger>
          </TabsList>

          {/* Library mode */}
          <TabsContent value="library" className="space-y-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="搜索食材名称..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8"
              />
            </div>

            {filtered.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                {searchQuery ? "未找到匹配的食材" : "暂无食材，请先添加"}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-[200px] overflow-y-auto">
                {filtered.map((ing) => (
                  <button key={ing.id} onClick={() => handleSelectIngredient(ing)}>
                    <Badge
                      variant={selectedIngredient?.id === ing.id ? "default" : "outline"}
                      className="cursor-pointer"
                    >
                      {ing.name}
                    </Badge>
                  </button>
                ))}
              </div>
            )}

            {selectedIngredient && (
              <div className="grid grid-cols-2 gap-3 pt-2 border-t">
                <div className="space-y-1.5">
                  <Label>数量</Label>
                  <Input
                    type="number"
                    min={1}
                    value={libAmount}
                    onChange={(e) => setLibAmount(e.target.value)}
                    placeholder="200"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>单位</Label>
                  <Input
                    value={libUnit}
                    onChange={(e) => setLibUnit(e.target.value)}
                    placeholder="克"
                  />
                </div>
              </div>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}
          </TabsContent>

          {/* Manual mode */}
          <TabsContent value="manual" className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="man-name">名称</Label>
              <Input
                id="man-name"
                value={manName}
                onChange={(e) => setManName(e.target.value)}
                maxLength={50}
                placeholder="例如：五花肉"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="man-amount">数量</Label>
                <Input
                  id="man-amount"
                  type="number"
                  min={1}
                  max={10000}
                  value={manAmount}
                  onChange={(e) => setManAmount(e.target.value)}
                  placeholder="200"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="man-unit">单位</Label>
                <Input
                  id="man-unit"
                  value={manUnit}
                  onChange={(e) => setManUnit(e.target.value)}
                  maxLength={20}
                  placeholder="克"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="man-cat">分类</Label>
              <Select
                id="man-cat"
                value={manCategory}
                onChange={(e) => setManCategory(e.target.value as IngredientCategory)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </Select>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}
          </TabsContent>
        </Tabs>
      </DialogContent>
      <DialogFooter>
        <Button variant="outline" onClick={() => handleClose(false)}>
          取消
        </Button>
        <Button
          onClick={mode === "library" ? handleLibrarySubmit : handleManualSubmit}
          disabled={mode === "library" ? !selectedIngredient : saving}
        >
          {saving ? "保存中..." : "添加"}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
