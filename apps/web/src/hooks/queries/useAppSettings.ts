import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as settingsRepo from "@/db/repositories/app-setting.repo";

export function useAppSetting(key: string) {
  return useQuery({
    queryKey: ["settings", key],
    queryFn: () => settingsRepo.getSetting(key),
    enabled: !!key,
  });
}

export function useSaveSetting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ key, value }: { key: string; value: string }) =>
      settingsRepo.setSetting(key, value),
    onSuccess: (_data, vars) => qc.invalidateQueries({ queryKey: ["settings", vars.key] }),
  });
}

export function useLlmSettings() {
  return useQuery({ queryKey: ["settings", "llm"], queryFn: settingsRepo.getLlmSettings });
}

export function useSaveLlmSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (settings: settingsRepo.LlmSettings) => settingsRepo.saveLlmSettings(settings),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["settings", "llm"] }),
  });
}
