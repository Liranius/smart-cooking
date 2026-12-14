import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as resourceRepo from "@/db/repositories/resource.repo";
import type { Device, Resource, DeviceId, ResourceId } from "@smart-cooking/shared-types";

export function useDevices() {
  return useQuery({ queryKey: ["devices"], queryFn: resourceRepo.getAllDevices });
}

export function useUpsertDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (device: Omit<Device, "id" | "createdAt"> & { id?: DeviceId }) =>
      resourceRepo.upsertDevice(device),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["devices"] }),
  });
}

export function useDeleteDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: DeviceId) => resourceRepo.deleteDevice(id),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ["devices"] }),
        qc.invalidateQueries({ queryKey: ["resources"] }),
      ]),
  });
}

export function useResources() {
  return useQuery({ queryKey: ["resources"], queryFn: resourceRepo.getAllResources });
}

export function useResourcesByType(type: string) {
  return useQuery({
    queryKey: ["resources", type],
    queryFn: () => resourceRepo.getResourcesByType(type),
  });
}

export function useUpsertResource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (res: Omit<Resource, "id" | "createdAt" | "updatedAt"> & { id?: ResourceId }) =>
      resourceRepo.upsertResource(res),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["resources"] }),
  });
}

export function useDeleteResource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: ResourceId) => resourceRepo.deleteResource(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["resources"] }),
  });
}
