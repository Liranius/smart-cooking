import { useState } from "react";
import { Wrench, Plus, Trash2, Cpu } from "lucide-react";
import { useResources, useUpsertResource, useDeleteResource } from "@/hooks/queries/useResources";
import { useDevices, useUpsertDevice, useDeleteDevice } from "@/hooks/queries/useResources";
import { useQueryClient } from "@tanstack/react-query";
import { seedDefaultResources } from "@/db/repositories/resource.repo";
import { useToast } from "@/components/Toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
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
import type {
  Resource,
  ResourceId,
  Device,
  DeviceId,
  ResourceType,
} from "@smart-cooking/shared-types";

const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  stove: "燃气灶",
  oven: "烤箱",
  steamer: "蒸锅",
  microwave: "微波炉",
  airFryer: "空气炸锅",
  riceCooker: "电饭煲",
  pot: "锅",
  pan: "炒锅",
  bowl: "碗",
  plate: "碟",
  cuttingBoard: "砧板",
  knife: "刀",
  cook: "主厨",
  other: "其他",
};

const RESOURCE_TYPES: ResourceType[] = [
  "stove",
  "oven",
  "steamer",
  "microwave",
  "airFryer",
  "riceCooker",
  "pot",
  "pan",
  "bowl",
  "plate",
  "cuttingBoard",
  "knife",
  "cook",
  "other",
];

function SeedDialog() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [seedDialog, setSeedDialog] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedDefaultResources();
      await queryClient.invalidateQueries({ queryKey: ["resources"] });
      setSeedDialog(false);
    } catch (err) {
      console.error("Seed failed:", err);
      toast("写入默认配置失败，请重试", "destructive");
    } finally {
      setSeeding(false);
    }
  };

  return (
    <Dialog open={seedDialog} onOpenChange={setSeedDialog}>
      <DialogHeader>
        <DialogTitle>欢迎使用 Smart Cooking</DialogTitle>
        <DialogDescription>
          检测到您还没有配置厨房资源。是否使用默认配置？您可以稍后在资源页面自行修改。
        </DialogDescription>
      </DialogHeader>
      <DialogContent>
        <p className="text-sm text-muted-foreground space-y-1">
          默认包含：主厨、燃气灶×2、炒锅、汤锅、砧板、菜刀、碗×4、碟×4
        </p>
      </DialogContent>
      <DialogFooter>
        <Button variant="outline" onClick={() => setSeedDialog(false)}>
          跳过
        </Button>
        <Button onClick={handleSeed} disabled={seeding}>
          {seeding ? "写入中..." : "使用默认配置"}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

export function ResourcesPage() {
  const { toast } = useToast();
  const { data: resources = [], isLoading } = useResources();
  const { data: devices = [] } = useDevices();
  const upsertResource = useUpsertResource();
  const deleteResource = useDeleteResource();
  const upsertDevice = useUpsertDevice();
  const deleteDevice = useDeleteDevice();

  const [tab, setTab] = useState("resources");
  const [deleteResourceId, setDeleteResourceId] = useState<ResourceId | null>(null);
  const [deleteDeviceId, setDeleteDeviceId] = useState<DeviceId | null>(null);

  // Resource dialog state
  const [resDialog, setResDialog] = useState(false);
  const [editingRes, setEditingRes] = useState<Resource | null>(null);
  const [resForm, setResForm] = useState({
    name: "",
    type: "other" as ResourceType,
    amount: 1,
    deviceId: "",
  });

  // Device dialog state
  const [devDialog, setDevDialog] = useState(false);
  const [editingDev, setEditingDev] = useState<Device | null>(null);
  const [devForm, setDevForm] = useState({ name: "", exclusive: false });

  const handleSaveResource = async (e: React.FormEvent) => {
    e.preventDefault();
    await upsertResource.mutateAsync({
      id: editingRes?.id,
      name: resForm.name,
      type: resForm.type,
      amount: resForm.amount,
      deviceId: (resForm.deviceId || undefined) as Resource["deviceId"],
    });
    setResDialog(false);
    setEditingRes(null);
    setResForm({ name: "", type: "other", amount: 1, deviceId: "" });
  };

  const openEditResource = (r: Resource) => {
    setEditingRes(r);
    setResForm({ name: r.name, type: r.type, amount: r.amount, deviceId: r.deviceId ?? "" });
    setResDialog(true);
  };

  const openNewResource = () => {
    setEditingRes(null);
    setResForm({ name: "", type: "other", amount: 1, deviceId: "" });
    setResDialog(true);
  };

  const handleSaveDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    await upsertDevice.mutateAsync({
      id: editingDev?.id,
      name: devForm.name,
      exclusive: devForm.exclusive,
    });
    setDevDialog(false);
    setEditingDev(null);
    setDevForm({ name: "", exclusive: false });
  };

  const openEditDevice = (d: Device) => {
    setEditingDev(d);
    setDevForm({ name: d.name, exclusive: d.exclusive });
    setDevDialog(true);
  };

  const openNewDevice = () => {
    setEditingDev(null);
    setDevForm({ name: "", exclusive: false });
    setDevDialog(true);
  };

  // Group resources by type
  const grouped = RESOURCE_TYPES.filter((t) => resources.some((r) => r.type === t)).map((t) => ({
    type: t,
    label: RESOURCE_TYPE_LABELS[t],
    items: resources.filter((r) => r.type === t),
  }));

  if (isLoading) {
    return <div className="text-muted-foreground">加载中...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">厨房资源</h1>
        <Button size="sm" onClick={openNewResource}>
          <Plus className="mr-2 h-4 w-4" />
          添加资源
        </Button>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="resources">
            <Wrench className="mr-1 h-4 w-4" />
            资源 ({resources.length})
          </TabsTrigger>
          <TabsTrigger value="devices">
            <Cpu className="mr-1 h-4 w-4" />
            设备 ({devices.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="resources">
          {grouped.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">
                暂无资源，点击上方按钮添加或初始化默认资源。
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {grouped.map((g) => (
                <Card key={g.type}>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">{g.label}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {g.items.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between rounded-md border px-3 py-2"
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-medium">{r.name}</span>
                          <Badge variant="secondary">×{r.amount}</Badge>
                          {r.deviceId && (
                            <Badge variant="outline">
                              {devices.find((d) => d.id === r.deviceId)?.name ?? r.deviceId}
                            </Badge>
                          )}
                        </div>
                        <div className="flex gap-1">
                          <Button size="sm" variant="ghost" onClick={() => openEditResource(r)}>
                            编辑
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeleteResourceId(r.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="devices">
          {devices.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">
                暂无设备。
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {devices.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-md border px-3 py-2"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-medium">{d.name}</span>
                    {d.exclusive && <Badge variant="secondary">互斥</Badge>}
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => openEditDevice(d)}>
                      编辑
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setDeleteDeviceId(d.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4">
            <Button size="sm" variant="outline" onClick={openNewDevice}>
              <Plus className="mr-2 h-4 w-4" />
              添加设备
            </Button>
          </div>
        </TabsContent>
      </Tabs>

      {/* First-run seeding dialog */}
      {!isLoading && resources.length === 0 && <SeedDialog />}

      {/* Resource form dialog */}
      <Dialog open={resDialog} onOpenChange={setResDialog}>
        <form onSubmit={handleSaveResource}>
          <DialogHeader>
            <DialogTitle>{editingRes ? "编辑资源" : "添加资源"}</DialogTitle>
            <DialogDescription>配置厨房中的工具、容器与设备关联。</DialogDescription>
          </DialogHeader>
          <DialogContent>
            <div className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="r-name">名称</Label>
                <Input
                  id="r-name"
                  required
                  value={resForm.name}
                  onChange={(e) => setResForm((p) => ({ ...p, name: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="r-type">类型</Label>
                <Select
                  id="r-type"
                  value={resForm.type}
                  onChange={(e) =>
                    setResForm((p) => ({ ...p, type: e.target.value as ResourceType }))
                  }
                >
                  {RESOURCE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {RESOURCE_TYPE_LABELS[t]} ({t})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="r-amount">数量</Label>
                <Input
                  id="r-amount"
                  type="number"
                  min={1}
                  max={99}
                  required
                  value={resForm.amount}
                  onChange={(e) =>
                    setResForm((p) => ({ ...p, amount: parseInt(e.target.value) || 1 }))
                  }
                />
              </div>
              {devices.length > 0 && (
                <div className="space-y-2">
                  <Label htmlFor="r-device">关联设备（可选）</Label>
                  <Select
                    id="r-device"
                    value={resForm.deviceId}
                    onChange={(e) => setResForm((p) => ({ ...p, deviceId: e.target.value }))}
                  >
                    <option value="">无</option>
                    {devices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                        {d.exclusive ? " (互斥)" : ""}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </div>
          </DialogContent>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setResDialog(false)}>
              取消
            </Button>
            <Button type="submit" disabled={upsertResource.isPending}>
              {upsertResource.isPending ? "保存中..." : "保存"}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      {/* Device form dialog */}
      <Dialog open={devDialog} onOpenChange={setDevDialog}>
        <form onSubmit={handleSaveDevice}>
          <DialogHeader>
            <DialogTitle>{editingDev ? "编辑设备" : "添加设备"}</DialogTitle>
            <DialogDescription>
              设备可包含多个资源，互斥设备上的不同资源不能同时使用（如微烤一体机）。
            </DialogDescription>
          </DialogHeader>
          <DialogContent>
            <div className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="d-name">名称</Label>
                <Input
                  id="d-name"
                  required
                  value={devForm.name}
                  onChange={(e) => setDevForm((p) => ({ ...p, name: e.target.value }))}
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="d-exclusive"
                  type="checkbox"
                  checked={devForm.exclusive}
                  onChange={(e) => setDevForm((p) => ({ ...p, exclusive: e.target.checked }))}
                />
                <Label htmlFor="d-exclusive">互斥设备</Label>
              </div>
            </div>
          </DialogContent>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDevDialog(false)}>
              取消
            </Button>
            <Button type="submit" disabled={upsertDevice.isPending}>
              {upsertDevice.isPending ? "保存中..." : "保存"}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      {/* Delete resource confirmation dialog */}
      {deleteResourceId && (
        <Dialog open={true} onOpenChange={() => setDeleteResourceId(null)}>
          <DialogHeader>
            <DialogTitle>确认删除</DialogTitle>
            <DialogDescription>确定要删除该资源吗？此操作不可撤销。</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteResourceId(null)}>
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                deleteResource.mutate(deleteResourceId, {
                  onError: () => toast("删除失败，请确认已存菜谱没有使用该资源", "destructive"),
                });
                setDeleteResourceId(null);
              }}
              disabled={deleteResource.isPending}
            >
              {deleteResource.isPending ? "删除中..." : "确认删除"}
            </Button>
          </DialogFooter>
        </Dialog>
      )}

      {/* Delete device confirmation dialog */}
      {deleteDeviceId && (
        <Dialog open={true} onOpenChange={() => setDeleteDeviceId(null)}>
          <DialogHeader>
            <DialogTitle>确认删除</DialogTitle>
            <DialogDescription>确定要删除该设备吗？此操作不可撤销。</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDeviceId(null)}>
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                deleteDevice.mutate(deleteDeviceId);
                setDeleteDeviceId(null);
              }}
              disabled={deleteDevice.isPending}
            >
              {deleteDevice.isPending ? "删除中..." : "确认删除"}
            </Button>
          </DialogFooter>
        </Dialog>
      )}
    </div>
  );
}
