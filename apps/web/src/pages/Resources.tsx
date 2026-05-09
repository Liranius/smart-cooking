import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Wrench } from "lucide-react";

export function ResourcesPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">厨房资源</h1>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wrench className="h-5 w-5" />
            资源与设备
          </CardTitle>
          <CardDescription>
            管理灶头、锅具、烤箱等厨房资源。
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
