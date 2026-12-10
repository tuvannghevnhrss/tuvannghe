/** RecruiterStore lưu trên trình duyệt (IndexedDB), tách riêng theo user id. */
import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction } from "idb";
import { applyStatus, changedFieldLabels, compareActivities } from "../candidates";
import { toIsoDate, toTimestamp } from "../dates";
import { defaultDataset } from "../defaults";
import { interviewLog, fillInterviews, legacyFields, scheduleChanged } from "../interviews";
import { fillOpenedAt, withOpenedAt } from "../jobs";
import { fillPersonKeys, personKeyOf, withPersonKeys } from "../people";
import { fillSalaryValues, parseSalary } from "../salary";
import { addMonths, ANON_REASONS, anonymizeCandidate, enforceAnonymization, anonymizeInterview, anonymizeTask, redactActivity, retentionLabel } from "../privacy";
import { defaultTemplates } from "../templates";
import type { QueueItem } from "../queue";
import { mergeDatasets } from "../merge";
import { activitySchema, candidateSchema, datasetSchema, interviewSchema, jobSchema, settingsSchema, sourceCostSchema, taskSchema, templateSchema } from "../schema";
import type { Activity, Candidate, CvTextRecord, Dataset, Interview, Job, Settings, SourceCost, Task } from "../types";
import type { BulkUndo } from "./RecruiterStore";
import type { CollectionName, Collections, Draft, ImportMode, RecruiterStore, StoreMeta, UpsertOptions } from "./RecruiterStore";

interface RecruiterDB extends DBSchema {
  jobs: { key: string; value: Collections["jobs"] };
  candidates: { key: string; value: Candidate };
  templates: { key: string; value: Collections["templates"] };
  activities: { key: string; value: Activity; indexes: { byCandidate: string } };
  /** "settings" và "meta" */
  kv: { key: string; value: unknown };
  /** Hàng chờ phân tích CV (xem RecruiterStore.queue). */
  cvQueue: { key: string; value: QueueItem };
  tasks: { key: string; value: Task };
  interviews: { key: string; value: Interview; indexes: { byCandidate: string } };
  sourceCosts: { key: string; value: SourceCost };
  /** Nội dung chữ của CV theo người (xem RecruiterStore.cvTexts). */
  cvTexts: { key: string; value: CvTextRecord };
}

type StoreName = "jobs" | "candidates" | "templates" | "activities" | "kv" | "tasks" | "interviews" | "sourceCosts" | "cvTexts";
/** Các kho thuộc dữ liệu tuyển dụng: nhập "Thay thế" xóa và nạp lại những kho này. */
const ALL_STORES: StoreName[] = ["jobs", "candidates", "templates", "activities", "kv", "tasks", "interviews", "sourceCosts"];
/** Kho mở trong mỗi giao dịch ghi; cvTexts có mặt để đổi khóa người cùng lúc với hồ sơ nhưng không bị "Thay thế" xóa. */
const TX_STORES: StoreName[] = [...ALL_STORES, "cvTexts"];
type WriteTx = IDBPTransaction<RecruiterDB, StoreName[], "readwrite">;

const SCHEMAS = { jobs: jobSchema, candidates: candidateSchema, templates: templateSchema, tasks: taskSchema, interviews: interviewSchema, sourceCosts: sourceCostSchema } as const;

export const databaseName = (userId: string) => `tvn-recruiter-${userId}`;

/** Phiên bản CSDL hiện tại. Tăng khi thêm khối nâng cấp mới trong createLocalStore. */
export const DB_VERSION = 8;
/** Thời gian tối đa chờ tab / lớp khác (vd lưu file liên kết lần cuối) trước khi đóng kết nối để nhường nâng cấp. */
const BLOCKING_GRACE_MS = 2000;

export type LocalStoreOptions = {
  userId: string;
  /** Chỉ dùng cho test: mở với phiên bản khác để mô phỏng bản mới hơn. */
  version?: number;
  /** Đang chờ vì tab khác (bản cũ) còn giữ kết nối. Tự tiếp tục khi tab đó đóng. */
  onBlocked?: () => void;
  /** Trình duyệt đã đóng kết nối ngoài ý muốn. */
  onTerminated?: () => void;
  /** Cho phép test cố định thời gian. */
  now?: () => Date;
};

export async function createLocalStore(options: LocalStoreOptions): Promise<RecruiterStore> {
  const { userId, now = () => new Date() } = options;
  if (!userId) throw new Error("Thiếu user id");
  const name = databaseName(userId);

  const blockingHandlers = new Set<() => void | Promise<void>>();
  let closed = false;
  let channel: BroadcastChannel | null = null;

  /** Tab khác cần nâng cấp CSDL: cho các bên (banner, tự lưu file liên kết) tối đa vài giây rồi đóng kết nối để tab mới không bị treo. */
  async function releaseForUpgrade() {
    await Promise.race([
      Promise.allSettled([...blockingHandlers].map((handler) => handler())),
      new Promise((resolve) => setTimeout(resolve, BLOCKING_GRACE_MS)),
    ]);
    closed = true;
    channel?.close();
    db.close();
  }

  const db: IDBPDatabase<RecruiterDB> = await openDB<RecruiterDB>(name, options.version ?? DB_VERSION, {
    // Các bước nâng cấp xếp theo thứ tự phiên bản tăng dần; thêm bản mới thì thêm một khối `if (oldVersion < N)` ở cuối.
    async upgrade(database, oldVersion, _newVersion, transaction) {
      // v1: các kho ban đầu
      if (oldVersion < 1) {
        database.createObjectStore("jobs", { keyPath: "id" });
        database.createObjectStore("candidates", { keyPath: "id" });
        database.createObjectStore("templates", { keyPath: "id" });
        database.createObjectStore("activities", { keyPath: "id" }).createIndex("byCandidate", "candidateId");
        database.createObjectStore("kv");
      }
      // v2: vị trí có ngày mở đợt tuyển; dữ liệu cũ được bù để hồ sơ cũ vẫn thuộc đợt hiện tại
      if (oldVersion >= 1 && oldVersion < 2) {
        const jobs = await transaction.objectStore("jobs").getAll();
        const candidates = await transaction.objectStore("candidates").getAll();
        const filled = withOpenedAt(jobs, candidates, toIsoDate(now()));
        await Promise.all(filled.filter((job, i) => job !== jobs[i]).map((job) => transaction.objectStore("jobs").put(job)));
      }
      // v3: hàng chờ phân tích CV
      if (oldVersion < 3) database.createObjectStore("cvQueue", { keyPath: "id" });
      // v4: kho ứng viên — khóa người cho hồ sơ cũ và kho nội dung CV
      if (oldVersion < 4) {
        database.createObjectStore("cvTexts", { keyPath: "personKey" });
        if (oldVersion >= 1) {
          const candidates = await transaction.objectStore("candidates").getAll();
          const keyed = withPersonKeys(candidates);
          await Promise.all(keyed.filter((c, i) => c !== candidates[i]).map((c) => transaction.objectStore("candidates").put(c)));
        }
      }
      // v5: việc cần làm / nhắc gọi lại
      if (oldVersion < 5) database.createObjectStore("tasks", { keyPath: "id" });
      // v6: phỏng vấn nhiều vòng; hồ sơ cũ có ngày PV được tạo thành vòng 1
      if (oldVersion < 6) {
        database.createObjectStore("interviews", { keyPath: "id" }).createIndex("byCandidate", "candidateId");
        if (oldVersion >= 1) {
          const candidates = await transaction.objectStore("candidates").getAll();
          const filled = fillInterviews({ interviews: [], candidates } as unknown as Dataset);
          for (const interview of filled.interviews) await transaction.objectStore("interviews").put(interview);
        }
      }
      // v7: chi phí tuyển dụng theo nguồn; điền số tiền lương tách từ chuỗi cho hồ sơ cũ
      if (oldVersion < 7) {
        database.createObjectStore("sourceCosts", { keyPath: "id" });
        if (oldVersion >= 1) {
          const store = transaction.objectStore("candidates");
          const candidates = await store.getAll();
          const filled = fillSalaryValues(candidates.map((c) => ({ ...c, expectedSalary: c.expectedSalary ?? "", expectedSalaryValue: c.expectedSalaryValue ?? null, offerSalaryValue: c.offerSalaryValue ?? null })));
          for (let i = 0; i < candidates.length; i++) {
            const c = filled[i];
            if (c.expectedSalary !== candidates[i].expectedSalary || c.expectedSalaryValue !== candidates[i].expectedSalaryValue || c.offerSalaryValue !== candidates[i].offerSalaryValue || c.expectedSalaryValue !== null) {
              await store.put(c);
            }
          }
        }
      }
      // v8: thêm mẫu tin "Xin đồng ý lưu hồ sơ" cho người đã dùng từ trước
      if (oldVersion >= 1 && oldVersion < 8) {
        const store = transaction.objectStore("templates");
        for (const t of defaultTemplates().filter((x) => x.name.startsWith("Xin đồng ý"))) {
          if (!(await store.get(t.id))) await store.put(t);
        }
      }
    },
    // tab khác đang chờ nâng cấp mà tab này còn giữ kết nối: nhường để không treo
    blocking() {
      void releaseForUpgrade();
    },
    // tab này đang chờ vì còn tab cũ giữ kết nối
    blocked() {
      options.onBlocked?.();
    },
    // trình duyệt tự đóng kết nối (hết dung lượng, người dùng xóa dữ liệu…)
    terminated() {
      closed = true;
      options.onTerminated?.();
    },
  });

  const timestamp = () => toTimestamp(now());
  const today = () => toIsoDate(now());
  const newId = () => crypto.randomUUID();

  const listeners = new Set<() => void>();
  channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(name);
  const emit = () => listeners.forEach((l) => l());
  if (channel) channel.onmessage = emit;

  const writeTx = () => db.transaction(TX_STORES, "readwrite") as WriteTx;

  /** Chạy một thao tác ghi trong một transaction, rồi báo cho người nghe. */
  async function write<T>(work: (tx: WriteTx) => Promise<T>): Promise<T> {
    const tx = writeTx();
    let result: T;
    try {
      result = await work(tx);
    } catch (err) {
      try {
        tx.abort();
      } catch {
        // transaction đã kết thúc
      }
      await tx.done.catch(() => {});
      throw err;
    }
    await tx.done;
    emit();
    channel?.postMessage("changed");
    return result;
  }

  const readMeta = async (tx: WriteTx) => (await tx.objectStore("kv").get("meta")) as StoreMeta;
  const readSettings = async (tx: WriteTx) => (await tx.objectStore("kv").get("settings")) as Settings;

  async function touch(tx: WriteTx, patch: Partial<StoreMeta> = {}) {
    const meta = await readMeta(tx);
    await tx.objectStore("kv").put({ ...meta, lastChangeAt: timestamp(), pristine: false, ...patch }, "meta");
  }

  async function putDataset(tx: WriteTx, data: Dataset) {
    await Promise.all([
      ...data.jobs.map((r) => tx.objectStore("jobs").put(r)),
      ...data.candidates.map((r) => tx.objectStore("candidates").put(r)),
      ...data.templates.map((r) => tx.objectStore("templates").put(r)),
      ...data.tasks.map((r) => tx.objectStore("tasks").put(r)),
      ...data.interviews.map((r) => tx.objectStore("interviews").put(r)),
      ...data.sourceCosts.map((r) => tx.objectStore("sourceCosts").put(r)),
      ...data.activities.map((r) => tx.objectStore("activities").put(r)),
      tx.objectStore("kv").put(data.settings, "settings"),
    ]);
  }

  async function readDataset(tx: WriteTx): Promise<Dataset> {
    const [jobs, candidates, templates, tasks, interviews, sourceCosts, activities, settings] = await Promise.all([
      tx.objectStore("jobs").getAll(),
      tx.objectStore("candidates").getAll(),
      tx.objectStore("templates").getAll(),
      tx.objectStore("tasks").getAll(),
      tx.objectStore("interviews").getAll(),
      tx.objectStore("sourceCosts").getAll(),
      tx.objectStore("activities").getAll(),
      readSettings(tx),
    ]);
    activities.sort(compareActivities);
    return { jobs, candidates, templates, tasks, interviews, sourceCosts, activities, settings };
  }

  async function log(tx: WriteTx, entry: Omit<Activity, "id" | "at" | "by" | "redacted" | "voided" | "voidedAt">): Promise<Activity> {
    const settings = await readSettings(tx);
    const activity = activitySchema.parse({ ...entry, id: newId(), at: timestamp(), by: settings.currentUserName });
    await tx.objectStore("activities").add(activity);
    return activity;
  }

  // Lần đầu vào: tạo dữ liệu mặc định (một transaction nên hai tab mở cùng lúc không tạo trùng)
  {
    const tx = writeTx();
    if (!(await tx.objectStore("kv").get("meta"))) {
      await putDataset(tx, defaultDataset(today()));
      const meta: StoreMeta = {
        lastBackupAt: "",
        lastChangeAt: "",
        createdAt: timestamp(),
        settingsDirty: false,
        pristine: true,
      };
      await tx.objectStore("kv").put(meta, "meta");
    }
    await tx.done;
  }

  async function saveCandidate(tx: WriteTx, draft: Draft<"candidates">, note: string, createdContent?: string): Promise<Candidate> {
    const store = tx.objectStore("candidates");
    const existing = draft.id ? await store.get(draft.id) : undefined;
    const stamp = timestamp();

    const jobTitleOf = async (jobId: string) => (await tx.objectStore("jobs").get(jobId))?.title ?? "";

    if (!existing) {
      const target = candidateSchema.parse({
        receivedDate: today(),
        ...draft,
        id: draft.id || newId(),
        createdAt: stamp,
        updatedAt: stamp,
      });
      if (!target.jobTitle && target.jobId) target.jobTitle = await jobTitleOf(target.jobId);
      target.personKey = personKeyOf(target);
      target.expectedSalaryValue = parseSalary(target.expectedSalary);
      target.offerSalaryValue = parseSalary(target.offerSalary);
      // Hồ sơ luôn bắt đầu ở "Mới"; quyết định sàng lọc được ghi thành một lần đổi trạng thái
      let saved: Candidate = { ...target, status: "Mới" };
      const created = target.cvFileName ? `Từ CV: ${target.cvFileName}` : "";
      await log(tx, {
        candidateId: saved.id,
        type: "created",
        fromStatus: "",
        toStatus: "Mới",
        content: createdContent ?? [created, target.aiScore != null ? `Điểm AI ${target.aiScore}` : ""].filter(Boolean).join(" · "),
      });
      if (target.status !== "Mới") {
        saved = applyStatus(saved, target.status, note || target.reason, today(), (await readSettings(tx)).probationDays);
        await log(tx, {
          candidateId: saved.id,
          type: "status",
          fromStatus: "Mới",
          toStatus: saved.status,
          content: note || target.reason,
        });
      }
      await store.put(saved);
      return saved;
    }

    const { status: nextStatus, ...fields } = draft;
    let next = candidateSchema.parse({ ...existing, ...fields, id: existing.id, createdAt: existing.createdAt });
    if (next.jobId !== existing.jobId) next.jobTitle = await jobTitleOf(next.jobId);
    // đổi SĐT/email thì đổi khóa người; các hồ sơ khác của người đó (và nội dung CV đã lưu) đi theo,
    // để sửa lỗi gõ SĐT ở một hồ sơ không tách người đó làm đôi
    next.expectedSalaryValue = parseSalary(next.expectedSalary);
    next.offerSalaryValue = parseSalary(next.offerSalary);
    const personKey = personKeyOf(next);
    if (next.personKey !== personKey) {
      const oldKey = existing.personKey;
      next.personKey = personKey;
      if (oldKey && oldKey !== personKey) await rekeyPerson(tx, oldKey, personKey, existing.id);
    }

    const changed = changedFieldLabels(existing, next);
    const statusChanged = nextStatus !== undefined && nextStatus !== existing.status;
    if (!changed.length && !statusChanged && next.hidden === existing.hidden) return existing;

    if (changed.length) {
      await log(tx, {
        candidateId: next.id,
        type: "update",
        fromStatus: "",
        toStatus: "",
        content: `Sửa: ${changed.join(", ")}`,
      });
    }
    if (statusChanged) {
      next = candidateSchema.parse(applyStatus(next, nextStatus, note, today(), (await readSettings(tx)).probationDays));
      await log(tx, {
        candidateId: next.id,
        type: "status",
        fromStatus: existing.status,
        toStatus: nextStatus,
        content: note,
      });
    }
    next.updatedAt = stamp;
    await store.put(next);
    return next;
  }

  /** Đồng bộ các trường PV cũ trên hồ sơ theo danh sách vòng (vòng sắp tới gần nhất, hoặc vòng cuối). */
  async function syncCandidateInterview(tx: WriteTx, candidateId: string) {
    const candidate = await tx.objectStore("candidates").get(candidateId);
    if (!candidate) return;
    const list = await tx.objectStore("interviews").index("byCandidate").getAll(candidateId);
    const fields = legacyFields(list, today());
    if (!fields) return;
    if (Object.entries(fields).every(([k, v]) => candidate[k as keyof typeof fields] === v)) return;
    await tx.objectStore("candidates").put({ ...candidate, ...fields, updatedAt: timestamp() });
  }

  async function saveInterview(tx: WriteTx, draft: Draft<"interviews">): Promise<Interview> {
    const store = tx.objectStore("interviews");
    const existing = draft.id ? await store.get(draft.id) : undefined;
    const candidateId = draft.candidateId ?? existing?.candidateId ?? "";
    if (!candidateId || !(await tx.objectStore("candidates").get(candidateId))) throw new Error("Không tìm thấy ứng viên");
    let round = draft.round;
    if (!existing && !round) {
      const siblings = await store.index("byCandidate").getAll(candidateId);
      round = Math.max(0, ...siblings.map((i) => i.round)) + 1;
    }
    let record = interviewSchema.parse({ ...existing, ...draft, ...(round ? { round } : {}), candidateId, id: draft.id || newId(), updatedAt: timestamp() });
    if (existing && scheduleChanged(existing, record)) record = { ...record, sequence: existing.sequence + 1 };
    await store.put(record);
    const content = interviewLog(existing, record);
    if (content) await log(tx, { candidateId, type: "interview", fromStatus: "", toStatus: "", content });
    await syncCandidateInterview(tx, candidateId);
    return record;
  }

  /** Đổi khóa người của các hồ sơ còn lại và của nội dung CV đã lưu. */
  async function rekeyPerson(tx: WriteTx, oldKey: string, newKey: string, exceptId: string) {
    const store = tx.objectStore("candidates");
    const siblings = (await store.getAll()).filter((c) => c.personKey === oldKey && c.id !== exceptId);
    await Promise.all(siblings.map((c) => store.put({ ...c, personKey: newKey, updatedAt: timestamp() })));
    const cv = await tx.objectStore("cvTexts").get(oldKey);
    if (cv) {
      await tx.objectStore("cvTexts").delete(oldKey);
      if (!(await tx.objectStore("cvTexts").get(newKey))) await tx.objectStore("cvTexts").put({ ...cv, personKey: newKey });
    }
  }

  async function saveRecord<K extends "jobs" | "templates" | "tasks" | "sourceCosts">(tx: WriteTx, collection: K, draft: Draft<K>): Promise<Collections[K]> {
    const store = tx.objectStore(collection);
    const existing = draft.id ? await store.get(draft.id) : undefined;
    let record = SCHEMAS[collection].parse({
      ...existing,
      ...draft,
      id: draft.id || newId(),
      updatedAt: timestamp(),
    }) as Collections[K];
    if (collection === "tasks") {
      let task = record as Task;
      if (!existing) {
        const me = (await readSettings(tx)).currentUserName;
        task = { ...task, createdBy: task.createdBy || me, assignee: task.assignee || task.createdBy || me };
      }
      // hoàn thành / mở lại việc: tự ghi hoặc xóa thời điểm hoàn thành
      if (task.done && !task.doneAt) task = { ...task, doneAt: timestamp() };
      if (!task.done && task.doneAt) task = { ...task, doneAt: "" };
      record = task as Collections[K];
    }
    // vị trí mới: đợt tuyển bắt đầu từ hôm nay nếu chưa chọn ngày
    if (collection === "jobs" && !(record as Job).openedAt) record = { ...record, openedAt: today() };
    await store.put(record);

    // Đổi tên vị trí → cập nhật tên trên hồ sơ ứng viên
    if (collection === "jobs" && existing) {
      const job = record as Job;
      const candidates = await tx.objectStore("candidates").getAll();
      await Promise.all(
        candidates
          .filter((c) => c.jobId === job.id && c.jobTitle !== job.title)
          .map((c) => tx.objectStore("candidates").put({ ...c, jobTitle: job.title, updatedAt: timestamp() })),
      );
    }
    return record;
  }

  const queue: RecruiterStore["queue"] = {
    async list() {
      return db.getAll("cvQueue");
    },
    async put(items) {
      const tx = db.transaction("cvQueue", "readwrite");
      await Promise.all([...items.map((item) => tx.store.put(item)), tx.done]);
    },
    async remove(ids) {
      const tx = db.transaction("cvQueue", "readwrite");
      await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
    },
    async clear() {
      await db.clear("cvQueue");
    },
  };

  const cvTexts: RecruiterStore["cvTexts"] = {
    list: async () => (await db.getAll("cvTexts")).sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
    get: (personKey) => db.get("cvTexts", personKey),
    async put(record) {
      await db.put("cvTexts", record);
    },
    async remove(personKeys) {
      const tx = db.transaction("cvTexts", "readwrite");
      await Promise.all([...personKeys.map((key) => tx.store.delete(key)), tx.done]);
    },
    async clear() {
      await db.clear("cvTexts");
    },
  };

  return {
    queue,
    cvTexts,
    async list<K extends CollectionName>(collection: K, options?: { includeHidden?: boolean }) {
      const all = (await db.getAll(collection)) as Collections[K][];
      return options?.includeHidden ? all : all.filter((r) => !r.hidden);
    },

    async get<K extends CollectionName>(collection: K, id: string) {
      return (await db.get(collection, id)) as Collections[K] | undefined;
    },

    async upsert<K extends CollectionName>(collection: K, draft: Draft<K>, options: UpsertOptions = {}) {
      return write(async (tx) => {
        const saved =
          collection === "candidates"
            ? await saveCandidate(tx, draft as Draft<"candidates">, options.note ?? "", options.createdContent)
            : collection === "interviews"
              ? await saveInterview(tx, draft as Draft<"interviews">)
              : await saveRecord(tx, collection as "jobs" | "templates" | "tasks" | "sourceCosts", draft as Draft<"jobs" | "templates" | "tasks" | "sourceCosts">);
        await touch(tx);
        return saved as Collections[K];
      });
    },

    async softDelete(collection, id) {
      await write(async (tx) => {
        const store = tx.objectStore(collection);
        const record = await store.get(id);
        if (!record) return;
        await store.put({ ...record, hidden: true, updatedAt: timestamp() });
        if (collection === "interviews") await syncCandidateInterview(tx, (record as Interview).candidateId);
        await touch(tx);
      });
    },

    async createCandidates(drafts, createdContent) {
      return write(async (tx) => {
        const saved: Candidate[] = [];
        for (const draft of drafts) saved.push(await saveCandidate(tx, { ...draft, id: undefined }, "", createdContent));
        if (saved.length) await touch(tx);
        return saved;
      });
    },

    async anonymizePerson(personKey, reason) {
      const result = await write(async (tx) => {
        const candidates = (await tx.objectStore("candidates").getAll()).filter((c) => (c.personKey || personKeyOf(c)) === personKey);
        if (!candidates.length) return { ids: [] as string[] };
        const stamp = timestamp();
        const anonKey = `i:anon-${newId()}`;
        const ids = candidates.map((c) => c.id);
        for (const c of candidates) await tx.objectStore("candidates").put(anonymizeCandidate(c, anonKey, stamp));
        for (const id of ids) {
          for (const a of await tx.objectStore("activities").index("byCandidate").getAll(id)) await tx.objectStore("activities").put(redactActivity(a));
          for (const i of await tx.objectStore("interviews").index("byCandidate").getAll(id)) await tx.objectStore("interviews").put(anonymizeInterview(i, stamp));
        }
        for (const t of await tx.objectStore("tasks").getAll()) if (ids.includes(t.candidateId)) await tx.objectStore("tasks").put(anonymizeTask(t, stamp));
        await tx.objectStore("cvTexts").delete(personKey);
        // dòng nhật ký này không chứa dữ liệu cá nhân
        for (const id of ids) await log(tx, { candidateId: id, type: "update", fromStatus: "", toStatus: "", content: `Ẩn danh hóa hồ sơ (${ANON_REASONS[reason]})` });
        await touch(tx);
        return { ids };
      });
      if (result.ids.length) {
        // hàng chờ phân tích CV còn giữ nội dung CV của người này
        const queued = await db.getAll("cvQueue");
        const doomed = queued.filter((q) => q.personKey === personKey || result.ids.includes(q.candidateId) || result.ids.includes(q.savedId)).map((q) => q.id);
        if (doomed.length) {
          const tx = db.transaction("cvQueue", "readwrite");
          await Promise.all([...doomed.map((id) => tx.store.delete(id)), tx.done]);
        }
      }
      return result.ids.length;
    },

    async extendRetention(personKey, months, reason) {
      return write(async (tx) => {
        const candidates = (await tx.objectStore("candidates").getAll()).filter((c) => (c.personKey || personKeyOf(c)) === personKey && !c.anonymizedAt);
        const until = addMonths(today(), months);
        const stamp = timestamp();
        for (const c of candidates) await tx.objectStore("candidates").put({ ...c, retentionUntil: until, updatedAt: stamp });
        const first = candidates[0];
        if (first) {
          await log(tx, { candidateId: first.id, type: "update", fromStatus: "", toStatus: "", content: `Gia hạn lưu hồ sơ đến ${retentionLabel(until)}${reason.trim() ? `: ${reason.trim()}` : ""}` });
        }
        await touch(tx);
        return until;
      });
    },

    async bulkUpdate(ids, change) {
      return write(async (tx) => {
        const store = tx.objectStore("candidates");
        const before: Candidate[] = [];
        const activityIds: string[] = [];
        const stamp = timestamp();
        const record = async (entry: Omit<Activity, "id" | "at" | "by" | "redacted" | "voided" | "voidedAt">) => activityIds.push((await log(tx, entry)).id);

        for (const id of new Set(ids)) {
          const existing = await store.get(id);
          if (!existing) continue;
          let next: Candidate = { ...existing };
          let changed = false;

          if (change.owner !== undefined && change.owner !== existing.owner) {
            next.owner = change.owner;
            changed = true;
            await record({ candidateId: id, type: "update", fromStatus: "", toStatus: "", content: "Sửa: Phụ trách" });
          }
          if (change.status && change.status !== existing.status) {
            next = applyStatus(next, change.status, change.note ?? "", today(), (await readSettings(tx)).probationDays);
            changed = true;
            await record({ candidateId: id, type: "status", fromStatus: existing.status, toStatus: change.status, content: change.note ?? "" });
          }
          const message = change.messages?.[id];
          if (message !== undefined) {
            changed = true;
            await record({ candidateId: id, type: "message", fromStatus: "", toStatus: "", content: message });
          }
          if (change.hidden && !existing.hidden) {
            next.hidden = true;
            changed = true;
            await record({ candidateId: id, type: "update", fromStatus: "", toStatus: "", content: "Ẩn hồ sơ" });
          }
          if (!changed) continue;
          before.push(existing);
          await store.put({ ...next, updatedAt: stamp });
        }
        if (before.length) await touch(tx);
        return { count: before.length, undo: { before, activityIds } satisfies BulkUndo };
      });
    },

    async undoBulk(undo) {
      await write(async (tx) => {
        const stamp = timestamp();
        // Không xóa dòng nhật ký mà đánh dấu "đã hoàn tác": file liên kết đã tự lưu trước khi hoàn tác vẫn chứa các dòng này,
        // nếu xóa thì lần đồng bộ sau sẽ đưa chúng trở lại và báo cáo tính sai.
        let changed = 0;
        for (const id of undo.activityIds) {
          const activity = await tx.objectStore("activities").get(id);
          if (!activity || activity.voided) continue;
          await tx.objectStore("activities").put({ ...activity, voided: true, voidedAt: stamp });
          changed++;
        }
        // đã hoàn tác rồi (bấm lại, hoặc nhập từ file đã hoàn tác): không khôi phục lần nữa để khỏi đè các sửa đổi sau đó
        if (!changed) return;
        // bản khôi phục mang dấu thời gian mới để thắng khi gộp với file liên kết
        for (const record of undo.before) {
          await tx.objectStore("candidates").put({ ...record, updatedAt: stamp });
          await log(tx, { candidateId: record.id, type: "update", fromStatus: "", toStatus: "", content: "Hoàn tác thao tác hàng loạt" });
        }
        await touch(tx);
      });
    },

    async listActivities(candidateId) {
      const list = candidateId
        ? await db.getAllFromIndex("activities", "byCandidate", candidateId)
        : await db.getAll("activities");
      return list.sort(compareActivities);
    },

    async addActivity({ candidateId, type, content }) {
      return write(async (tx) => {
        const candidate = await tx.objectStore("candidates").get(candidateId);
        if (!candidate) throw new Error("Không tìm thấy ứng viên");
        const activity = await log(tx, { candidateId, type, fromStatus: "", toStatus: "", content });
        await tx.objectStore("candidates").put({ ...candidate, updatedAt: timestamp() });
        await touch(tx);
        return activity;
      });
    },

    async getSettings() {
      return (await db.get("kv", "settings")) as Settings;
    },

    async saveSettings(patch) {
      return write(async (tx) => {
        const current = await readSettings(tx);
        const next = settingsSchema.parse({ ...current, ...patch });
        await tx.objectStore("kv").put(next, "settings");
        // Chỉ đổi "Tôi là" thì không coi là sửa dữ liệu dùng chung
        const shared = Object.keys(patch).some((k) => k !== "currentUserName");
        if (shared) await touch(tx, { settingsDirty: true });
        return next;
      });
    },

    async getMeta() {
      return (await db.get("kv", "meta")) as StoreMeta;
    },

    async markBackedUp() {
      await write(async (tx) => {
        const meta = await readMeta(tx);
        await tx.objectStore("kv").put({ ...meta, lastBackupAt: timestamp(), settingsDirty: false }, "meta");
      });
    },

    async exportAll() {
      return readDataset(writeTx());
    },

    async importAll(data: Dataset, mode: ImportMode, options: { restoreAnonymized?: boolean } = {}) {
      // Kiểm tra toàn bộ trước khi động tới dữ liệu đang có
      const incoming = datasetSchema.parse(data);
      await write(async (tx) => {
        const current = await readDataset(tx);
        const meta = await readMeta(tx);
        // Máy mới chỉ có dữ liệu mẫu thì "gộp" cũng là thay thế, để không lẫn dữ liệu mẫu vào
        const next =
          mode === "replace" || meta.pristine
            ? {
                ...(options.restoreAnonymized ? incoming : enforceAnonymization(incoming, [current])),
                settings: { ...incoming.settings, currentUserName: current.settings.currentUserName, logoDataUrl: current.settings.logoDataUrl },
              }
            : mergeDatasets(incoming, current, { preferLocalSettings: meta.settingsDirty });
        await Promise.all(ALL_STORES.filter((s) => s !== "kv").map((s) => tx.objectStore(s).clear()));
        const filled = fillInterviews(fillPersonKeys(fillOpenedAt(next, today())));
        await putDataset(tx, { ...filled, candidates: fillSalaryValues(filled.candidates) });
        await touch(tx, { settingsDirty: false });
      });
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    onBlocking(handler) {
      blockingHandlers.add(handler);
      return () => blockingHandlers.delete(handler);
    },

    close() {
      listeners.clear();
      blockingHandlers.clear();
      if (closed) return;
      closed = true;
      channel?.close();
      db.close();
    },
  };
}
