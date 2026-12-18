import {
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { applyOptimisticItem, type OrbitRecord } from "../lib/ui.ts";
import {
  apiFetch,
  type AccountMap,
  type DraftRecord,
  type FeaturesState,
  type FeedMap,
  type PlanState,
  type SessionRecord,
} from "./client.ts";

export const orbitKeys = {
  all: ["orbit"] as const,
  items: ["orbit", "items"] as const,
  plan: ["orbit", "plan"] as const,
  features: ["orbit", "features"] as const,
  watch: ["orbit", "watch"] as const,
  status: ["orbit", "status"] as const,
  accounts: ["orbit", "accounts"] as const,
  activity: ["orbit", "activity"] as const,
};

export function createOrbitQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        refetchInterval: 15000,
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: true,
        retry: 1,
        staleTime: 5000,
      },
    },
  });
}

export async function flushOfflineCaptures(): Promise<string> {
  let issue = "";
  try {
    for (const key of Object.keys(localStorage).filter((k) =>
      k.startsWith("orbit.capture."),
    )) {
      const id = key.slice("orbit.capture.".length);
      const title = localStorage.getItem(key);
      if (localStorage.getItem("orbit.rejected." + id)) {
        issue = "A draft needs recovery in Settings.";
        continue;
      }
      if (title) {
        try {
          const saved = await apiFetch<{ id?: string }>("capture", "POST", {
            id,
            title,
          });
          if (saved?.id === id) localStorage.removeItem(key);
        } catch (error) {
          const status = (error as { status?: number })?.status;
          if (status !== undefined && [400, 413, 422].includes(status)) {
            localStorage.setItem("orbit.rejected." + id, "yes");
            issue = "A draft needs recovery in Settings.";
          } else if (!issue) {
            issue = "Offline task pending. Will retry.";
          }
        }
      }
    }
  } catch {
    issue = "Device storage unavailable";
  }
  return issue;
}

const EMPTY_FEATURES: FeaturesState = { meetings: [] };
const EMPTY_ITEMS: OrbitRecord[] = [];
const EMPTY_FEEDS: FeedMap = {};
const EMPTY_STATUS: Record<string, string> = {};
const EMPTY_ACCOUNTS: AccountMap = {};
const EMPTY_SESSIONS: SessionRecord[] = [];

export function useWorkspaceData() {
  const queryClient = useQueryClient();

  const itemsQuery = useQuery({
    queryKey: orbitKeys.items,
    queryFn: async () => {
      const captureIssue = await flushOfflineCaptures();
      const items = await apiFetch<OrbitRecord[]>("items");
      return { items, captureIssue };
    },
  });

  const planQuery = useQuery({
    queryKey: orbitKeys.plan,
    queryFn: () => apiFetch<PlanState>("plan"),
  });

  const featuresQuery = useQuery({
    queryKey: orbitKeys.features,
    queryFn: () => apiFetch<FeaturesState>("features"),
  });

  const watchQuery = useQuery({
    queryKey: orbitKeys.watch,
    queryFn: () => apiFetch<FeedMap>("watch"),
  });

  const statusQuery = useQuery({
    queryKey: orbitKeys.status,
    queryFn: () => apiFetch<Record<string, string>>("status"),
  });

  const accountsQuery = useQuery({
    queryKey: orbitKeys.accounts,
    queryFn: () => apiFetch<AccountMap>("accounts"),
  });

  const activityQuery = useQuery({
    queryKey: orbitKeys.activity,
    queryFn: () => apiFetch<SessionRecord[]>("activity"),
  });

  const syncIssue = itemsQuery.isError
    ? "Server unavailable"
    : itemsQuery.data?.captureIssue ||
      (planQuery.isError
        ? "Could not refresh plan"
        : featuresQuery.isError
          ? "Could not refresh features"
          : watchQuery.isError
            ? "Could not refresh watch"
            : statusQuery.isError
              ? "Could not refresh status"
              : accountsQuery.isError
                ? "Could not refresh accounts"
                : activityQuery.isError
                  ? "Could not refresh activity"
                  : "");

  const invalidateAll = () =>
    queryClient.invalidateQueries({ queryKey: orbitKeys.all });

  return {
    items: itemsQuery.data?.items ?? EMPTY_ITEMS,
    loading: itemsQuery.isPending,
    plan: planQuery.data ?? null,
    features: featuresQuery.data ?? EMPTY_FEATURES,
    feeds: watchQuery.data ?? EMPTY_FEEDS,
    status: statusQuery.data ?? EMPTY_STATUS,
    accounts: accountsQuery.data ?? EMPTY_ACCOUNTS,
    sessions: activityQuery.data ?? EMPTY_SESSIONS,
    syncIssue,
    invalidateAll,
  };
}

export function useSaveItemMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (item: DraftRecord) =>
      apiFetch<OrbitRecord>(
        "items" + (item.id ? "/" + encodeURIComponent(item.id) : ""),
        item.id ? "PATCH" : "POST",
        item,
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: orbitKeys.all });
    },
  });
}

export function useDeleteItemMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<unknown>("items/" + encodeURIComponent(id), "DELETE", {}),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: orbitKeys.all });
    },
  });
}

export function useOptimisticPatchMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<OrbitRecord> }) =>
      apiFetch<OrbitRecord>("items/" + encodeURIComponent(id), "PATCH", patch),
    onMutate: async ({ id, patch }) => {
      await queryClient.cancelQueries({ queryKey: orbitKeys.items });
      const previous = queryClient.getQueryData<{
        items: OrbitRecord[];
        captureIssue: string;
      }>(orbitKeys.items);
      if (previous) {
        queryClient.setQueryData(orbitKeys.items, {
          ...previous,
          items: applyOptimisticItem(previous.items, id, patch).next,
        });
      }
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(orbitKeys.items, context.previous);
      }
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: orbitKeys.all });
    },
  });
}

export function useSyncNowMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<Record<string, string>>("sync", "POST", {}),
    onSuccess: async (nextStatus) => {
      queryClient.setQueryData(orbitKeys.status, nextStatus);
      await queryClient.invalidateQueries({ queryKey: orbitKeys.all });
    },
  });
}
