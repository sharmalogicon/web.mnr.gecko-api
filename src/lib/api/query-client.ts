import { QueryClient } from "@tanstack/react-query";

/** One client per tab. Nothing is retried behind the user's back: error states offer Retry, writes never repeat. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false, networkMode: "always", retry: false },
    mutations: { networkMode: "always", retry: false },
  },
});
