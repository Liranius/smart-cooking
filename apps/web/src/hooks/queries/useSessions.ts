import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as sessionRepo from "@/db/repositories/session.repo";
import type {
  SessionId,
  ScheduledStep,
  ResourceSnapshot,
  RecipeId,
  DateString,
} from "@smart-cooking/shared-types";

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

export function useCreateSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: {
      date: DateString;
      resourcesSnapshot: ResourceSnapshot;
      recipeIds: RecipeId[];
    }) => sessionRepo.createSession(params.date, params.resourcesSnapshot, params.recipeIds),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sessions"] }),
  });
}

export function useUpdateSessionStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: SessionId; status: "planning" | "cooking" | "done" }) =>
      sessionRepo.updateSessionStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sessions"] }),
  });
}

export function useUpdateSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      updates,
    }: {
      id: SessionId;
      updates: { notes?: string; totalDurationSec?: number; schedule?: ScheduledStep[] };
    }) => sessionRepo.updateSession(id, updates),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sessions"] }),
  });
}

export function useDeleteSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: SessionId) => sessionRepo.deleteSession(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sessions"] }),
  });
}

export function useBatchDeleteSessions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: SessionId[]) => sessionRepo.batchDeleteSessions(ids),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sessions"] }),
  });
}
