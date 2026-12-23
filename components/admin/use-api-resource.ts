"use client";

import { useEffect, useState } from "react";
import type { ApiDataResult } from "@/lib/api-client/request";
import { ADMIN_LOGIN_PATH } from "@/lib/auth/paths";

interface ResourceState<T> {
  key: string;
  result: ApiDataResult<T>;
}

/**
 * Loads data whenever `key` changes (pass null to load nothing). `key` must
 * describe everything the request depends on, and `load` must be memoised
 * (useCallback) so it doesn't trigger a reload on every render. Requests that are superseded
 * or unmounted are cancelled, so a slow, outdated response can never
 * overwrite a newer one. An expired session sends the admin to the login page.
 */
export function useApiResource<T>(
  key: string | null,
  load: (signal: AbortSignal) => Promise<ApiDataResult<T>>,
) {
  const [state, setState] = useState<ResourceState<T> | null>(null);
  const [latestData, setLatestData] = useState<T | null>(null);

  useEffect(() => {
    if (key === null) {
      return;
    }

    const controller = new AbortController();

    load(controller.signal).then((result) => {
      if (controller.signal.aborted) {
        return;
      }
      if (!result.ok && result.status === 401) {
        window.location.replace(ADMIN_LOGIN_PATH);
        return;
      }
      setState({ key, result });
      if (result.ok) {
        setLatestData(result.data);
      }
    });

    return () => controller.abort();
  }, [key, load]);

  const current = state?.key === key ? state.result : null;

  return {
    /** True while the response for the current key hasn't arrived yet. */
    isLoading: key !== null && current === null,
    /** Data for the current key, or null while loading or after an error. */
    data: current?.ok ? current.data : null,
    /** The most recent successful data for any key, to keep on screen while reloading. */
    latestData,
    error: current && !current.ok ? current.message : null,
  };
}
