"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { aiConfigKey, DEFAULT_AI_CONFIG, parseAiConfig, type AiConfig } from "@/lib/recruiter/ai/config";

type Value = { config: AiConfig; update: (patch: Partial<AiConfig>) => void };

const Context = createContext<Value>({ config: DEFAULT_AI_CONFIG, update: () => {} });
export const useAiConfig = () => useContext(Context);

export function AiConfigProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [config, setConfig] = useState<AiConfig>(DEFAULT_AI_CONFIG);
  const storageKey = aiConfigKey(userId);

  useEffect(() => {
    const read = () => setConfig(parseAiConfig(localStorage.getItem(storageKey)));
    read();
    // xóa key ở tab này thì tab khác cũng bỏ key
    const onStorage = (e: StorageEvent) => e.key === storageKey && read();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [storageKey]);

  const update = useCallback(
    (patch: Partial<AiConfig>) => {
      setConfig((current) => {
        const next = { ...current, ...patch };
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // trình duyệt chặn lưu: vẫn dùng được trong phiên này
        }
        return next;
      });
    },
    [storageKey],
  );

  return <Context.Provider value={{ config, update }}>{children}</Context.Provider>;
}
