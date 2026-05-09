import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { BookOpen } from "lucide-react";

export function RecipesPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">菜谱库</h1>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            已保存菜谱
          </CardTitle>
          <CardDescription>
            管理已生成的菜谱，支持多选生成今日计划。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            功能开发中，敬请期待...
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
