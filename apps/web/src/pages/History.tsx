import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { History } from "lucide-react";

export function HistoryPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">烹饪历史</h1>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5" />
            历史记录
          </CardTitle>
          <CardDescription>
            查看过往的烹饪 session 记录。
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
