"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

interface AdminRefreshContextValue {
  refresh: (() => void) | null;
  setRefresh: (handler: (() => void) | null) => void;
}

const AdminRefreshContext = createContext<AdminRefreshContextValue | null>(null);

export function AdminRefreshProvider({ children }: { children: ReactNode }) {
  const [refresh, setRefreshState] = useState<(() => void) | null>(null);
  const setRefresh = useCallback((handler: (() => void) | null) => {
    setRefreshState(() => handler);
  }, []);
  const value = useMemo(() => ({ refresh, setRefresh }), [refresh, setRefresh]);

  return <AdminRefreshContext.Provider value={value}>{children}</AdminRefreshContext.Provider>;
}

export function useAdminRefreshAction() {
  return useContext(AdminRefreshContext)?.refresh ?? null;
}

/** Registers the current page's reload handler with the shared admin header. */
export function useRegisterAdminRefresh(handler: () => void) {
  const context = useContext(AdminRefreshContext);

  useEffect(() => {
    if (!context) return;
    context.setRefresh(handler);
    return () => context.setRefresh(null);
  }, [context, handler]);
}
