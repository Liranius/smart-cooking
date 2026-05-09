import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { ChefHat } from "lucide-react";

export function TodayPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">今日烹饪</h1>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ChefHat className="h-5 w-5" />
            开始规划
          </CardTitle>
          <CardDescription>
            输入今天想做的菜，自动生成总耗时最短的烹饪工序。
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
