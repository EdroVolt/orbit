import { linkedPayload } from "../features/editor/linkedTask.ts";
import {
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  applyOptimisticItem,
  buildRevertPatch,
  type OrbitRecord,
} from "../lib/ui.ts";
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

let flushInFlight: Promise<string> | null = null;

export async function refreshRecoveredItems(
  client: QueryClient,
  refresh: () => void,
) {
  try {
    // A running flush may already have skipped this draft as rejected.
    if (flushInFlight) await flushInFlight;
    await client.invalidateQueries({ queryKey: orbitKeys.items });
  } finally {
    // A second rejection can leave cached items and the warning unchanged.
    refresh();
  }
}

export function flushOfflineCaptures(): Promise<string> {
  if (flushInFlight) return flushInFlight;
  const pending = (async () => {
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
  })().finally(() => {
    if (flushInFlight === pending) flushInFlight = null;
  });
  flushInFlight = pending;
  return pending;
}

const EMPTY_FEATURES: FeaturesState = { meetings: [] };
const EMPTY_ITEMS: OrbitRecord[] = [];
const EMPTY_FEEDS: FeedMap = {};
const EMPTY_STATUS: Record<string, string> = {};
const EMPTY_ACCOUNTS: AccountMap = {};
const EMPTY_SESSIONS: SessionRecord[] = [];

export function useWorkspaceData(compact: boolean, selected: string) {
  const queryClient = useQueryClient();

  type WorkspaceItems = {
    items: OrbitRecord[];
    captureIssue: string;
    counts?: Record<string, number>;
  };
  const itemsKey = compact
    ? [...orbitKeys.items, "summary", selected]
    : orbitKeys.items;
  const itemsQuery = useQuery<WorkspaceItems>({
    queryKey: itemsKey,
    placeholderData: (previous, query) =>
      compact && query?.queryKey[2] === "summary" ? previous : undefined,
    queryFn: async ({ signal }): Promise<WorkspaceItems> => {
      const captureIssue = await flushOfflineCaptures();
      if (compact) {
        const data = await apiFetch<{
          items: OrbitRecord[];
          counts: Record<string, number>;
        }>(
          "items?view=summary&selected=" + encodeURIComponent(selected),
          "GET",
          undefined,
          signal,
        );
        return { ...data, captureIssue };
      }
      const items = await apiFetch<OrbitRecord[]>(
        "items",
        "GET",
        undefined,
        signal,
      );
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
    itemsKey,
    counts: itemsQuery.data?.counts,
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

const SECONDARY_KEYS = [
  orbitKeys.plan,
  orbitKeys.features,
  orbitKeys.watch,
  orbitKeys.status,
  orbitKeys.accounts,
  orbitKeys.activity,
] as const;

function invalidateSecondary(queryClient: QueryClient) {
  for (const queryKey of SECONDARY_KEYS) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

export function useSaveItemMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (item: DraftRecord) =>
      item.link
        ? apiFetch<OrbitRecord>("inbox/tasks", "POST", linkedPayload(item))
        : apiFetch<OrbitRecord>(
            "items" + (item.id ? "/" + encodeURIComponent(item.id) : ""),
            item.id ? "PATCH" : "POST",
            item,
          ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: orbitKeys.items });
      invalidateSecondary(queryClient);
    },
  });
}

export function useDeleteItemMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<unknown>("items/" + encodeURIComponent(id), "DELETE", {}),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: orbitKeys.items });
      invalidateSecondary(queryClient);
    },
  });
}

const PATCH_MUTATION_KEY = ["orbit", "patch"] as const;

export function useOptimisticPatchMutation(itemsKey: readonly unknown[]) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: PATCH_MUTATION_KEY,
    mutationFn: ({ id, patch }: { id: string; patch: Partial<OrbitRecord> }) =>
      apiFetch<OrbitRecord>("items/" + encodeURIComponent(id), "PATCH", patch),
    onMutate: async ({ id, patch }) => {
      await queryClient.cancelQueries({ queryKey: orbitKeys.items });
      const current = queryClient.getQueryData<{
        items: OrbitRecord[];
        captureIssue: string;
      }>(itemsKey);
      let revertPatch: Partial<OrbitRecord> | null = null;
      if (current) {
        const { next, previous } = applyOptimisticItem(
          current.items,
          id,
          patch,
        );
        if (previous) {
          revertPatch = buildRevertPatch(previous, patch);
          queryClient.setQueryData(itemsKey, {
            ...current,
            items: next,
          });
        }
      }
      return { id, revertPatch, itemsKey };
    },
    onError: (_err, _vars, context) => {
      if (!context?.revertPatch) return;
      queryClient.setQueryData<{
        items: OrbitRecord[];
        captureIssue: string;
      }>(context.itemsKey, (curr) =>
        curr
          ? {
              ...curr,
              items: applyOptimisticItem(
                curr.items,
                context.id,
                context.revertPatch!,
              ).next,
            }
          : curr,
      );
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: PATCH_MUTATION_KEY }) <= 1) {
        void queryClient.invalidateQueries({ queryKey: orbitKeys.all });
      }
    },
  });
}

export function useSyncNowMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<Record<string, string>>("sync", "POST", {}),
    onSuccess: (nextStatus) => {
      queryClient.setQueryData(orbitKeys.status, nextStatus);
      void queryClient.invalidateQueries({ queryKey: orbitKeys.all });
    },
  });
}

export function useInboxPurgeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      mode: "archive-fyi" | "purge-archived";
      olderThanDays?: number;
    }) =>
      apiFetch<{ updated?: number; deleted?: number }>(
        "inbox/purge",
        "POST",
        payload,
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: orbitKeys.items });
    },
  });
}
