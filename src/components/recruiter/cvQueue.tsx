"use client";

/**
 * Hàng chờ CV. Đặt ở khung ứng dụng để chuyển trang không mất, và được lưu trong IndexedDB của trình duyệt
 * (theo từng tài khoản) để tải lại trang cũng không mất. Chỉ lưu nội dung chữ đã đọc, không lưu file gốc.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { analyzeCv, ApiClientError, extractCv, STOP_BATCH_CODES } from "@/lib/recruiter/ai/client";
import type { AiConfig } from "@/lib/recruiter/ai/config";
import { parseAiResult } from "@/lib/recruiter/ai/parseResult";
import { CV_UPLOAD_MAX_BYTES } from "@/lib/recruiter/ai/providers";
import { resultToForm, type ReviewForm } from "@/lib/recruiter/analysis";
import { findContacts, maskPII } from "@/lib/recruiter/pii";
import { isQueueBusy, restoreQueue, staleItems, type QueueContextInfo, type QueueItem, type QueueStatus } from "@/lib/recruiter/queue";
import type { AiResult } from "@/lib/recruiter/schema";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Job } from "@/lib/recruiter/types";

export type { QueueContextInfo, QueueItem, QueueStatus };

export const QUEUE_LABELS: Record<QueueStatus, string> = {
  reading: "đang đọc",
  waiting: "chờ AI",
  analyzing: "đang phân tích",
  done: "xong",
  error: "lỗi",
  saved: "đã lưu",
};

const MIN_TEXT_CHARS = 80;
const CONCURRENCY = 2;
/** Gom nhiều thay đổi liên tiếp (vd đang gõ) thành một lần ghi. */
const SAVE_DELAY_MS = 250;

export const textForAi = (item: QueueItem, config: AiConfig) => (config.maskPII ? maskPII(item.text) : item.text);

const hasText = (text: string) => text.replace(/\s/g, "").length >= MIN_TEXT_CHARS;

async function runPool<T>(items: T[], worker: (item: T) => Promise<void>) {
  const pending = [...items];
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, pending.length) }, async () => {
      for (let item = pending.shift(); item !== undefined; item = pending.shift()) await worker(item);
    }),
  );
}

function useQueueState() {
  const store = useRecruiterStore();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [batch, setBatch] = useState<{ done: number; total: number } | null>(null);
  // bản mới nhất cho các tác vụ bất đồng bộ
  const ref = useRef<QueueItem[]>([]);
  const batchRunning = useRef(false);
  // mục cần ghi / cần xóa khỏi kho, chờ lần ghi kế tiếp
  const dirty = useRef(new Set<string>());
  const gone = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const actions = useMemo(() => {
    const flush = async () => {
      clearTimeout(timer.current);
      const put = [...dirty.current].map((id) => ref.current.find((i) => i.id === id)).filter((i): i is QueueItem => !!i);
      const remove = [...gone.current];
      dirty.current.clear();
      gone.current.clear();
      try {
        if (put.length) await store.queue.put(put);
        if (remove.length) await store.queue.remove(remove);
      } catch {
        // không ghi được (hết dung lượng, chế độ ẩn danh…): hàng chờ vẫn dùng được trong phiên này
      }
    };
    const schedule = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
    };
    const markDirty = (ids: string[]) => {
      ids.forEach((id) => {
        gone.current.delete(id);
        dirty.current.add(id);
      });
      schedule();
    };
    const markGone = (ids: string[]) => {
      ids.forEach((id) => {
        dirty.current.delete(id);
        gone.current.add(id);
      });
      schedule();
    };

    const commit = (next: QueueItem[]) => {
      ref.current = next;
      setItems(next);
    };
    const find = (id: string) => ref.current.find((i) => i.id === id);
    const patch = (id: string, change: Partial<QueueItem>) => {
      commit(ref.current.map((i) => (i.id === id ? { ...i, ...change } : i)));
      markDirty([id]);
    };
    const drop = (ids: string[]) => {
      commit(ref.current.filter((i) => !ids.includes(i.id)));
      markGone(ids);
      setSelectedId((current) => (ids.includes(current) ? (ref.current[0]?.id ?? "") : current));
    };

    const create = (info: QueueContextInfo, fileName: string, status: QueueStatus): QueueItem => ({
      ...info,
      id: crypto.randomUUID(),
      fileName,
      status,
      text: "",
      contact: { email: "", phone: "" },
      error: "",
      errorCode: "",
      paste: "",
      result: null,
      form: null,
      savedId: "",
      personKey: "",
      candidateId: "",
      createdAt: Date.now(),
      savedAt: 0,
    });
    const append = (added: QueueItem[]) => {
      commit([...ref.current, ...added]);
      markDirty(added.map((i) => i.id));
    };

    const read = async (id: string, file: File) => {
      try {
        if (file.size > CV_UPLOAD_MAX_BYTES) throw new ApiClientError("FILE_TOO_LARGE", "File vượt quá 4 MB.");
        const { text, email, phone } = await extractCv(file);
        patch(id, { text, contact: { email, phone }, status: "waiting" });
      } catch (err) {
        patch(id, { status: "error", error: err instanceof ApiClientError ? err.message : "Không đọc được file." });
      }
    };

    const applyResult = (id: string, result: AiResult) => {
      const item = find(id);
      if (item) patch(id, { result, form: resultToForm(result, item.contact), status: "done", error: "" });
    };

    /** Trả về mã lỗi (nếu có) để "Phân tích tất cả" biết khi nào dừng. */
    const analyze = async (id: string, config: AiConfig, job: Job | undefined): Promise<string> => {
      const item = find(id);
      if (!item || item.status === "analyzing" || !item.text.trim()) return "";
      if (!job) {
        patch(id, { status: "error", error: "Vị trí của CV này đã bị xóa." });
        return "";
      }
      patch(id, { status: "analyzing", error: "", errorCode: "" });
      try {
        applyResult(id, await analyzeCv(config, job, textForAi(item, config)));
        return "";
      } catch (err) {
        const message = err instanceof ApiClientError ? err.message : "Không phân tích được.";
        patch(id, { status: "error", error: `AI lỗi: ${message}`, errorCode: err instanceof ApiClientError ? err.code : "" });
        return err instanceof ApiClientError ? err.code : "UNKNOWN";
      }
    };

    return {
      flush,
      select: setSelectedId,

      /** Nạp hàng chờ đã lưu; gộp với các mục vừa thêm trong lúc chờ nạp. */
      restore(records: unknown[]) {
        const { items: restored, changed, expired } = restoreQueue(records, Date.now());
        const have = new Set(ref.current.map((i) => i.id));
        const merged = [...restored.filter((i) => !have.has(i.id)), ...ref.current];
        commit(merged);
        setSelectedId((current) => current || merged[0]?.id || "");
        if (changed.length) markDirty(changed);
        if (expired.length) markGone(expired);
      },

      async addFiles(files: File[], info: QueueContextInfo) {
        const added = files.map((file) => ({ file, item: create(info, file.name, "reading") }));
        if (!added.length) return;
        append(added.map((a) => a.item));
        setSelectedId(added[0].item.id);
        await runPool(added, ({ file, item }) => read(item.id, file));
      },

      /** Chấm lại một CV đã lưu trong kho ứng viên cho vị trí khác. */
      addStored(info: QueueContextInfo, stored: { fileName: string; text: string; personKey: string; candidateId?: string }) {
        const item = { ...create(info, stored.fileName, "waiting"), text: stored.text, contact: findContacts(stored.text), personKey: stored.personKey, candidateId: stored.candidateId ?? "" };
        append([item]);
        setSelectedId(item.id);
      },

      addPasted(info: QueueContextInfo) {
        const item = create(info, `CV dán thủ công ${ref.current.length + 1}`, "waiting");
        append([item]);
        setSelectedId(item.id);
      },

      remove: (id: string) => drop([id]),
      /** Xóa các CV chưa lưu nằm trong hàng chờ quá 7 ngày. */
      removeStale: () => drop(staleItems(ref.current, Date.now()).map((i) => i.id)),

      /** Xóa toàn bộ hàng chờ, cả trong bộ nhớ lẫn trong trình duyệt. */
      async clearAll() {
        clearTimeout(timer.current);
        dirty.current.clear();
        gone.current.clear();
        commit([]);
        setSelectedId("");
        try {
          await store.queue.clear();
        } catch {
          // không xóa được thì lần mở sau sẽ thấy lại
        }
      },

      setText(id: string, text: string) {
        const item = find(id);
        if (!item) return;
        const status = item.status === "error" && hasText(text) ? "waiting" : item.status;
        const contact = findContacts(text);
        patch(id, { text, contact, status, error: status === "waiting" ? "" : item.error });
      },

      setPaste: (id: string, paste: string) => patch(id, { paste }),

      /** Chế độ copy-dán: đọc câu trả lời người dùng dán vào. Ném AiResultError nếu sai. */
      readPasted(id: string) {
        const item = find(id);
        if (item) applyResult(id, parseAiResult(item.paste));
      },

      setForm(id: string, change: Partial<ReviewForm>) {
        const item = find(id);
        if (item?.form) patch(id, { form: { ...item.form, ...change } });
      },

      analyze,

      async analyzeAll(config: AiConfig, jobs: Job[], onStop: (message: string) => void) {
        if (batchRunning.current) return;
        const ids = ref.current.filter((i) => i.status === "waiting" && i.text.trim()).map((i) => i.id);
        if (!ids.length) return;
        batchRunning.current = true;
        let done = 0;
        let stopped = false;
        setBatch({ done, total: ids.length });
        await runPool(ids, async (id) => {
          if (stopped) return;
          const code = await analyze(id, config, jobs.find((j) => j.id === find(id)?.jobId));
          setBatch({ done: ++done, total: ids.length });
          if (STOP_BATCH_CODES.has(code) && !stopped) {
            stopped = true;
            onStop(find(id)?.error ?? "Đã dừng phân tích.");
          }
        });
        batchRunning.current = false;
        setBatch(null);
      },

      /** Sau khi lưu: đánh dấu và chuyển sang CV kế tiếp chưa lưu. */
      markSaved(id: string, savedId: string) {
        const index = ref.current.findIndex((i) => i.id === id);
        patch(id, { status: "saved", savedId, savedAt: Date.now() });
        const rest = [...ref.current.slice(index + 1), ...ref.current.slice(0, index)];
        const next = rest.find((i) => i.status !== "saved");
        if (next) setSelectedId(next.id);
        return !!next;
      },
    };
  }, [store]);

  // nạp hàng chờ đã lưu lần trước
  useEffect(() => {
    let alive = true;
    store.queue
      .list()
      .then((records) => alive && actions.restore(records))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [store, actions]);

  // ghi ngay khi rời trang hoặc chuyển tab, không chờ hết thời gian gom
  useEffect(() => {
    const save = () => void actions.flush();
    const onHide = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", save);
      save();
    };
  }, [actions]);

  // kết quả đã được lưu cục bộ nên chỉ cảnh báo khi còn lời gọi đang chạy
  const busy = isQueueBusy(items);
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  return { items, selected: items.find((i) => i.id === selectedId), batch, ...actions };
}

const QueueContext = createContext<ReturnType<typeof useQueueState> | null>(null);

export function CvQueueProvider({ children }: { children: ReactNode }) {
  return <QueueContext.Provider value={useQueueState()}>{children}</QueueContext.Provider>;
}

export function useCvQueue() {
  const queue = useContext(QueueContext);
  if (!queue) throw new Error("Thiếu CvQueueProvider");
  return queue;
}
