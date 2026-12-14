import { useEffect } from "react";
import { useToast } from "@/components/Toast";
import { localDate } from "@/lib/local-date";
import { useTodayStore } from "@/stores/today";

export function useCookingDay() {
  const date = useTodayStore((state) => state.date);
  const { toast } = useToast();
  useEffect(() => {
    let timer: number;
    function syncDay() {
      window.clearTimeout(timer);
      const now = new Date();
      const state = useTodayStore.getState();
      if (localDate(now) !== state.date) {
        if (state.timeline.length) {
          state.reset();
          toast("日期已变更，原计划已保存在历史中，可复制为今日计划");
        } else {
          // Keep unscheduled ingredient edits. They have no session to freeze.
          useTodayStore.setState({ date: localDate(now) });
        }
      }
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = window.setTimeout(syncDay, midnight.getTime() - now.getTime());
    }
    syncDay();
    window.addEventListener("focus", syncDay);
    window.addEventListener("pageshow", syncDay);
    document.addEventListener("visibilitychange", syncDay);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", syncDay);
      window.removeEventListener("pageshow", syncDay);
      document.removeEventListener("visibilitychange", syncDay);
    };
  }, [toast]);
  return date;
}
