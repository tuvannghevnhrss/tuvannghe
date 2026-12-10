"use client";

/** Giữ file đã liên kết và tự đồng bộ sau mỗi thay đổi, ở mọi trang của ứng dụng. */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  dataSignature,
  FileSyncError,
  hasWritePermission,
  loadLinkedFile,
  saveLinkedFile,
  syncWithFile,
  type LinkedFile,
} from "@/lib/recruiter/fileLink";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";

const SYNC_DELAY_MS = 2500;
const FILE_TYPES = [
  { description: "Excel", accept: { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"] } },
];

type Picker = {
  showOpenFilePicker?: (o: object) => Promise<LinkedFile[]>;
  showSaveFilePicker?: (o: object) => Promise<LinkedFile>;
};

export type FileLinkStatus = "off" | "needs-permission" | "syncing" | "ok" | "error";

type Value = {
  supported: boolean;
  status: FileLinkStatus;
  fileName: string;
  error: string;
  link: (kind: "open" | "create") => Promise<void>;
  reconnect: () => Promise<void>;
  unlink: () => Promise<void>;
};

const Context = createContext<Value | null>(null);
export const useFileLink = () => useContext(Context)!;

export function FileLinkProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const store = useRecruiterStore();
  const [file, setFile] = useState<LinkedFile | null>(null);
  const [status, setStatus] = useState<FileLinkStatus>("off");
  const [error, setError] = useState("");
  const [supported, setSupported] = useState(false);
  const lastWritten = useRef("");
  const queue = useRef<Promise<void>>(Promise.resolve());

  const actions = useMemo(() => {
    /** Chạy lần lượt; khóa giữa các tab để hai tab không ghi đè nhau. */
    const sync = (target: LinkedFile, onlyIfChanged: boolean) => {
      const task = async () => {
        try {
          if (onlyIfChanged && (await dataSignature(store)) === lastWritten.current) return;
          setStatus("syncing");
          const work = async () => {
            lastWritten.current = await syncWithFile(store, target);
          };
          if (navigator.locks) await navigator.locks.request(`tvn-recruiter-file-${userId}`, work);
          else await work();
          setStatus("ok");
          setError("");
        } catch (err) {
          setStatus("error");
          setError(err instanceof FileSyncError ? err.message : "Chưa tự lưu được vào file.");
        }
      };
      queue.current = queue.current.then(task);
      return queue.current;
    };

    return {
      sync,
      async link(kind: "open" | "create") {
        const picker = window as unknown as Picker;
        let target: LinkedFile;
        try {
          target =
            kind === "open"
              ? (await picker.showOpenFilePicker!({ types: FILE_TYPES }))[0]
              : await picker.showSaveFilePicker!({ types: FILE_TYPES, suggestedName: "DuLieuTuyenDung.xlsx" });
          if (!(await hasWritePermission(target, true))) return;
        } catch {
          return; // người dùng bấm Hủy
        }
        setFile(target);
        await saveLinkedFile(userId, target);
        await sync(target, false);
      },
      async unlink() {
        await saveLinkedFile(userId, null);
        setFile(null);
        setStatus("off");
        setError("");
        lastWritten.current = "";
      },
    };
  }, [store, userId]);

  // mở lại file lần trước; trình duyệt có thể yêu cầu người dùng bấm để cấp quyền lại
  useEffect(() => {
    const available = "showSaveFilePicker" in window;
    setSupported(available);
    if (!available) return;
    let alive = true;
    void loadLinkedFile(userId).then(async (saved) => {
      if (!alive || !saved) return;
      setFile(saved);
      if (await hasWritePermission(saved, false)) await actions.sync(saved, false);
      else setStatus("needs-permission");
    });
    return () => {
      alive = false;
    };
  }, [actions, userId]);

  // tab khác (bản mới) cần nâng cấp CSDL: dừng tự lưu, cố lưu lần cuối nếu còn thay đổi chưa vào file
  const stopped = useRef(false);
  useEffect(
    () =>
      store.onBlocking(async () => {
        stopped.current = true;
        if (file && status !== "needs-permission" && status !== "off") await actions.sync(file, true);
      }),
    [actions, file, status, store],
  );

  // tự lưu sau mỗi thay đổi
  const active = !!file && status !== "needs-permission";
  useEffect(() => {
    if (!file || !active) return;
    let timer: ReturnType<typeof setTimeout>;
    const unsubscribe = store.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(() => !stopped.current && void actions.sync(file, true), SYNC_DELAY_MS);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [actions, active, file, store]);

  const value: Value = {
    supported,
    status,
    fileName: file?.name ?? "",
    error,
    link: actions.link,
    unlink: actions.unlink,
    async reconnect() {
      if (file && (await hasWritePermission(file, true))) await actions.sync(file, false);
    },
  };

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
