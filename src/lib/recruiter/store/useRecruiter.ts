"use client";

/** React hooks đọc dữ liệu qua RecruiterStore và tự render lại khi dữ liệu đổi. */
import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from "react";
import type { Dataset } from "../types";
import type { RecruiterStore, StoreMeta } from "./RecruiterStore";

type State = { data: Dataset | null; meta: StoreMeta | null; error: string };

const EMPTY: State = { data: null, meta: null, error: "" };

const StoreContext = createContext<RecruiterStore | null>(null);
const DataContext = createContext<State>(EMPTY);

/** Đọc dữ liệu một lần cho cả ứng dụng; mọi component dùng chung kết quả. */
export function RecruiterStoreProvider({ store, children }: { store: RecruiterStore; children: ReactNode }) {
  const [state, setState] = useState<State>(EMPTY);

  useEffect(() => {
    let alive = true;
    let latest = 0;
    const load = async () => {
      const request = ++latest;
      try {
        const [all, meta] = await Promise.all([store.exportAll(), store.getMeta()]);
        // bỏ kết quả cũ nếu đã có lần tải mới hơn
        if (!alive || request !== latest) return;
        const data: Dataset = {
          ...all,
          jobs: all.jobs.filter((r) => !r.hidden),
          candidates: all.candidates.filter((r) => !r.hidden),
          templates: all.templates.filter((r) => !r.hidden),
        };
        setState({ data, meta, error: "" });
      } catch {
        if (alive) setState((s) => ({ ...s, error: "Không đọc được dữ liệu trên trình duyệt này." }));
      }
    };
    void load();
    const unsubscribe = store.subscribe(() => void load());
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [store]);

  return createElement(StoreContext.Provider, { value: store }, createElement(DataContext.Provider, { value: state }, children));
}

export function useRecruiterStore(): RecruiterStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error("Thiếu RecruiterStoreProvider");
  return store;
}

/** Toàn bộ dữ liệu (đã bỏ bản ghi ẩn) — quy mô một nhóm tuyển dụng đủ nhỏ để đọc hết. */
export function useRecruiterData() {
  const state = useContext(DataContext);
  return { ...state, loading: !state.data && !state.error };
}
