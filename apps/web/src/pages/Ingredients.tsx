import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { ShoppingBasket } from "lucide-react";

export function IngredientsPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">食材库</h1>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShoppingBasket className="h-5 w-5" />
            食材管理
          </CardTitle>
          <CardDescription>
            查看和管理所有已保存的食材。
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
