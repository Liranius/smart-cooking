import { useMemo } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { GanttChart as GanttIcon } from "lucide-react";
import type { ScheduledStep, RecipeId } from "@smart-cooking/shared-types";

interface GanttChartProps {
  timeline: ScheduledStep[];
  totalDurationSec: number;
  steps: Map<string, { description: string; recipeName: string; needsAttention: boolean }>;
}

const COLORS = [
  "bg-blue-500",
  "bg-green-500",
  "bg-purple-500",
  "bg-orange-500",
  "bg-pink-500",
  "bg-teal-500",
  "bg-indigo-500",
  "bg-red-500",
];

export function CookGanttChart({ timeline, totalDurationSec, steps }: GanttChartProps) {
  const recipeColors = useMemo(() => {
    const map = new Map<RecipeId, string>();
    let i = 0;
    for (const s of timeline) {
      if (!map.has(s.recipeId)) {
        map.set(s.recipeId, COLORS[i % COLORS.length]);
        i++;
      }
    }
    return map;
  }, [timeline]);

  // Group timeline into lanes (non-overlapping rows)
  const lanes = useMemo(() => {
    const rows: ScheduledStep[][] = [];
    const sorted = [...timeline].sort((a, b) => a.startSec - b.startSec);

    for (const step of sorted) {
      let placed = false;
      for (const row of rows) {
        const last = row[row.length - 1];
        if (last.endSec <= step.startSec) {
          row.push(step);
          placed = true;
          break;
        }
      }
      if (!placed) {
        rows.push([step]);
      }
    }
    return rows;
  }, [timeline]);

  if (totalDurationSec === 0 || timeline.length === 0) return null;

  const maxTime = totalDurationSec;
  const labelCount = Math.min(6, Math.ceil(maxTime / 60));
  const labelInterval = maxTime / labelCount;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <GanttIcon className="h-4 w-4" />
          烹饪甘特图
          <Badge variant="secondary" className="ml-auto">
            总耗时 {formatDuration(totalDurationSec)}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {/* Time labels */}
        <div className="flex border-b pb-1 mb-2 text-[10px] text-muted-foreground">
          <div className="w-24 shrink-0" />
          <div className="flex-1 flex">
            {Array.from({ length: labelCount + 1 }).map((_, i) => (
              <div key={i} className="flex-1 text-left">
                {formatMinSec(i * labelInterval)}
              </div>
            ))}
          </div>
        </div>

        {/* Lanes */}
        <div className="space-y-1">
          {lanes.map((row, laneIdx) => (
            <div key={laneIdx} className="flex items-center">
              <div className="w-24 shrink-0 text-[10px] text-muted-foreground">
                通道 {laneIdx + 1}
              </div>
              <div className="flex-1 relative h-6">
                {row.map((step) => {
                  const pct = (step.startSec / maxTime) * 100;
                  const width = ((step.endSec - step.startSec) / maxTime) * 100;
                  const color = recipeColors.get(step.recipeId) ?? "bg-gray-500";
                  const stepKey = `${step.recipeId}::${step.stepId}`;
                  const info = steps.get(stepKey);

                  return (
                    <div
                      key={step.id}
                      className={`absolute h-5 rounded ${color} flex items-center px-1 overflow-hidden`}
                      style={{ left: `${pct}%`, width: `${Math.max(width, 0.5)}%` }}
                      title={`${info?.recipeName ?? ""}: ${info?.description ?? step.stepId} (${formatDuration(step.endSec - step.startSec)})`}
                    >
                      <span className="text-[9px] text-white truncate leading-tight">
                        {info?.description ?? step.stepId}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap gap-3 mt-3 pt-3 border-t">
          {Array.from(recipeColors).map(([recipeId, color]) => {
            const info = timeline.find((s) => s.recipeId === recipeId);
            const stepKey = info ? `${info.recipeId}::${info.stepId}` : null;
            const stepInfo = stepKey ? steps.get(stepKey) : null;
            return (
              <div key={recipeId} className="flex items-center gap-1 text-xs">
                <div className={`w-3 h-3 rounded ${color}`} />
                {stepInfo?.recipeName ?? recipeId}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}时${m}分${s}秒`;
  if (m > 0) return `${m}分${s}秒`;
  return `${s}秒`;
}

function formatMinSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
