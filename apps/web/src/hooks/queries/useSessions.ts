import { useTodayStore } from "@/stores/today";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as sessionRepo from "@/db/repositories/session.repo";
import type { SessionId, DateString } from "@smart-cooking/shared-types";

export function useSessions() {
  return useQuery({ queryKey: ["sessions"], queryFn: sessionRepo.getAllSessions });
}

export function useSession(id: SessionId) {
  return useQuery({
    queryKey: ["sessions", id],
    queryFn: () => sessionRepo.getSessionById(id),
    enabled: !!id,
  });
}

export function useTodaySession(date: DateString) {
  return useQuery({
    queryKey: ["sessions", "today", date],
    queryFn: () => sessionRepo.getTodaySession(date),
    enabled: !!date,
  });
}

export function useSavePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: sessionRepo.savePlan,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sessions"] }),
  });
}

export function useUpdateSessionStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: SessionId; status: "cooking" | "done" }) =>
      sessionRepo.updateSessionStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sessions"] }),
  });
}

function useAfterDelete() {
  const qc = useQueryClient();
  return (_: void, deleted: SessionId | SessionId[]) => {
    const ids = Array.isArray(deleted) ? deleted : [deleted];
    const today = useTodayStore.getState();
    if (today.timeline.length && ids.includes(today.timeline[0].sessionId)) today.reset();
    // A cached inactive query could otherwise restore the deleted timeline on navigation.
    qc.removeQueries({ queryKey: ["sessions", "today"], type: "inactive" });
    return qc.invalidateQueries({ queryKey: ["sessions"] });
  };
}

export function useDeleteSession() {
  const onSuccess = useAfterDelete();
  return useMutation({
    mutationFn: (id: SessionId) => sessionRepo.deleteSession(id),
    onSuccess,
  });
}

export function useBatchDeleteSessions() {
  const onSuccess = useAfterDelete();
  return useMutation({
    mutationFn: (ids: SessionId[]) => sessionRepo.batchDeleteSessions(ids),
    onSuccess,
  });
}
