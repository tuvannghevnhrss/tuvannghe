"use client";

/**
 * Hàng chờ CV. Chỉ nằm trong bộ nhớ (không ghi ra đâu), đặt ở khung ứng dụng
 * để chuyển sang trang khác rồi quay lại không bị mất.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { analyzeCv, ApiClientError, extractCv, STOP_BATCH_CODES } from "@/lib/recruiter/ai/client";
import type { AiConfig } from "@/lib/recruiter/ai/config";
import { parseAiResult } from "@/lib/recruiter/ai/parseResult";
import { CV_UPLOAD_MAX_BYTES } from "@/lib/recruiter/ai/providers";
import { resultToForm, type ReviewForm } from "@/lib/recruiter/analysis";
import { findContacts, maskPII } from "@/lib/recruiter/pii";
import type { AiResult } from "@/lib/recruiter/schema";
import type { Job } from "@/lib/recruiter/types";

export type QueueStatus = "reading" | "waiting" | "analyzing" | "done" | "error" | "saved";

export const QUEUE_LABELS: Record<QueueStatus, string> = {
  reading: "đang đọc",
  waiting: "chờ AI",
  analyzing: "đang phân tích",
  done: "xong",
  error: "lỗi",
  saved: "đã lưu",
};

export type QueueContextInfo = { jobId: string; source: string; owner: string; receivedDate: string };

export type QueueItem = QueueContextInfo & {
  id: string;
  fileName: string;
  text: string;
  contact: { email: string; phone: string };
  status: QueueStatus;
  error: string;
  /** Mã lỗi của lần phân tích gần nhất (vd MODEL_NOT_FOUND). */
  errorCode: string;
  paste: string;
  result: AiResult | null;
  form: ReviewForm | null;
  savedId: string;
};

const MIN_TEXT_CHARS = 80;
const CONCURRENCY = 2;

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
  const [items, setItems] = useState<QueueItem[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [batch, setBatch] = useState<{ done: number; total: number } | null>(null);
  // bản mới nhất cho các tác vụ bất đồng bộ
  const ref = useRef<QueueItem[]>([]);
  const batchRunning = useRef(false);

  const actions = useMemo(() => {
    const commit = (next: QueueItem[]) => {
      ref.current = next;
      setItems(next);
    };
    const find = (id: string) => ref.current.find((i) => i.id === id);
    const patch = (id: string, change: Partial<QueueItem>) =>
      commit(ref.current.map((i) => (i.id === id ? { ...i, ...change } : i)));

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
    });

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
      select: setSelectedId,

      async addFiles(files: File[], info: QueueContextInfo) {
        const added = files.map((file) => ({ file, item: create(info, file.name, "reading") }));
        if (!added.length) return;
        commit([...ref.current, ...added.map((a) => a.item)]);
        setSelectedId(added[0].item.id);
        await runPool(added, ({ file, item }) => read(item.id, file));
      },

      addPasted(info: QueueContextInfo) {
        const item = create(info, `CV dán thủ công ${ref.current.length + 1}`, "waiting");
        commit([...ref.current, item]);
        setSelectedId(item.id);
      },

      remove(id: string) {
        commit(ref.current.filter((i) => i.id !== id));
        setSelectedId((current) => (current === id ? (ref.current[0]?.id ?? "") : current));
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
        patch(id, { status: "saved", savedId });
        const rest = [...ref.current.slice(index + 1), ...ref.current.slice(0, index)];
        const next = rest.find((i) => i.status !== "saved");
        if (next) setSelectedId(next.id);
        return !!next;
      },
    };
  }, []);

  // cảnh báo trước khi đóng tab nếu còn kết quả chưa lưu
  const unsaved = items.some((i) => i.status === "done");
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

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
