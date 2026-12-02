import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { History, Eye, Copy, Clock, Trash2 } from "lucide-react";
import {
  useSessions,
  useSession,
  useDeleteSession,
  useBatchDeleteSessions,
} from "@/hooks/queries/useSessions";
import { Button } from "@/components/ui/button";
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
import type { SessionId } from "@smart-cooking/shared-types";

const todayDate = new Date().toISOString().slice(0, 10);

function formatDate(d: string): string {
  const date = new Date(d);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function HistoryPage() {
  const { data: sessions = [], isLoading } = useSessions();
  const deleteSession = useDeleteSession();
  const navigate = useNavigate();
  const { toast } = useToast();
  const batchDelete = useBatchDeleteSessions();

  const [selected, setSelected] = useState<Set<SessionId>>(new Set());
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);

  const toggleSelect = (id: SessionId) => {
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
    toast(`已删除 ${selected.size} 条记录`);
  };

  const [detailId, setDetailId] = useState<SessionId | null>(null);

  if (isLoading) return <div className="text-muted-foreground">加载中...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">烹饪历史</h1>
        <div className="flex items-center gap-2">
          {selected.size > 0 && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setConfirmBatchDelete(true)}
              disabled={batchDelete.isPending}
            >
              <Trash2 className="mr-1 h-4 w-4" />
              删除 ({selected.size})
            </Button>
          )}
          <Badge variant="secondary">{sessions.length} 条记录</Badge>
        </div>
      </div>

      {sessions.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <History className="mx-auto h-8 w-8 mb-2 opacity-50" />
            <p>暂无烹饪记录。</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {sessions.map((s) => {
            const isToday = s.date === todayDate;
            const isPast = s.date < todayDate && s.immutable;

            return (
              <div
                key={s.id}
                className={`flex items-center gap-3 rounded-lg border px-4 py-3 cursor-pointer transition-colors ${
                  selected.has(s.id) ? "border-primary bg-primary/5" : ""
                }`}
                onClick={() => toggleSelect(s.id)}
              >
                <input
                  type="checkbox"
                  checked={selected.has(s.id)}
                  onChange={() => toggleSelect(s.id)}
                  className="h-4 w-4 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium">{formatDate(s.date)}</p>
                    <Badge
                      variant={
                        s.status === "done"
                          ? "default"
                          : s.status === "cooking"
                            ? "secondary"
                            : "outline"
                      }
                      className="text-xs"
                    >
                      {s.status === "planning"
                        ? "规划中"
                        : s.status === "cooking"
                          ? "烹饪中"
                          : "已完成"}
                    </Badge>
                    {isPast && (
                      <Badge variant="outline" className="text-xs">
                        只读
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    <Clock className="inline h-3 w-3 mr-0.5" />
                    {formatDuration(s.totalDurationSec)} · {s.recipeIds.length} 道菜
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDetailId(s.id);
                    }}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                  {!isToday && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={(e) => {
                        e.stopPropagation();
                        return navigate("/today", { state: { fromSession: s.id } });
                      }}
                      title="复制为今日计划"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {confirmBatchDelete && (
        <Dialog open={true} onOpenChange={() => setConfirmBatchDelete(false)}>
          <DialogHeader>
            <DialogTitle>确认删除</DialogTitle>
            <DialogDescription>
              确定要删除选中的 {selected.size} 条烹饪记录吗？此操作不可撤销。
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

      {detailId && (
        <SessionDetailDialog
          id={detailId}
          onClose={() => setDetailId(null)}
          onDelete={() => {
            deleteSession.mutate(detailId, {
              onSuccess: () => {
                setDetailId(null);
                toast("已删除");
              },
              onError: () => {
                toast("删除失败", "destructive");
              },
            });
          }}
        />
      )}
    </div>
  );
}

function SessionDetailDialog({
  id,
  onClose,
  onDelete,
}: {
  id: SessionId;
  onClose: () => void;
  onDelete: () => void;
}) {
  const { data: session, isLoading } = useSession(id);
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <>
      <Dialog open={true} onOpenChange={onClose}>
        <DialogHeader>
          <DialogTitle>{session ? formatDate(session.date) : "加载中..."}</DialogTitle>
        </DialogHeader>
        <DialogContent>
          {isLoading ? (
            <div className="text-muted-foreground py-4">加载中...</div>
          ) : session ? (
            <div className="space-y-4 mt-2">
              <div className="flex gap-2">
                <Badge
                  variant={
                    session.status === "done"
                      ? "default"
                      : session.status === "cooking"
                        ? "secondary"
                        : "outline"
                  }
                >
                  {session.status === "planning"
                    ? "规划中"
                    : session.status === "cooking"
                      ? "烹饪中"
                      : "已完成"}
                </Badge>
                <Badge variant="secondary">总耗时 {formatDuration(session.totalDurationSec)}</Badge>
                <Badge variant="outline">{session.recipeIds.length} 道菜</Badge>
              </div>
              {session.notes && <p className="text-sm text-muted-foreground">{session.notes}</p>}
              {session.schedule.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-2">
                    步骤清单 ({session.schedule.length})
                  </p>
                  <ol className="space-y-1 text-sm">
                    {session.schedule
                      .sort((a, b) => a.startSec - b.startSec)
                      .map((s, i) => (
                        <li key={s.id} className="flex gap-2">
                          <span className="text-muted-foreground">{i + 1}.</span>
                          <span>{s.stepId}</span>
                          <span className="ml-auto text-xs text-muted-foreground">
                            {formatMinSec(s.startSec)} - {formatMinSec(s.endSec)}
                          </span>
                        </li>
                      ))}
                  </ol>
                </div>
              )}
            </div>
          ) : null}
        </DialogContent>
        <DialogFooter className="flex justify-between">
          <Button variant="destructive" size="sm" onClick={() => setConfirmDelete(true)}>
            删除
          </Button>
          <Button variant="outline" onClick={onClose}>
            关闭
          </Button>
        </DialogFooter>
      </Dialog>

      {confirmDelete && (
        <Dialog open={true} onOpenChange={() => setConfirmDelete(false)}>
          <DialogHeader>
            <DialogTitle>确认删除</DialogTitle>
            <DialogDescription>确定要删除这条烹饪记录吗？此操作不可撤销。</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirmDelete(false);
                onDelete();
              }}
            >
              确认删除
            </Button>
          </DialogFooter>
        </Dialog>
      )}
    </>
  );
}

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}时${m}分`;
  if (m > 0) return `${m}分钟`;
  return `${sec}秒`;
}

function formatMinSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
