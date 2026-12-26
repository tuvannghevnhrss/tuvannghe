/** Video phỏng vấn thử, chỉ nằm trong IndexedDB của trình duyệt này. Không có chỗ nào gửi chúng lên máy chủ. */
import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { SelfCheck } from "./selfCheck";
import type { InterviewAnswerReview } from "./types";

export type Take = {
  id: number;
  sessionId: string;
  /** Thứ tự câu trong buổi, từ 0 */
  index: number;
  seconds: number;
  video: Blob;
  check?: SelfCheck;
  /** Góp ý của đúng lần quay này; máy chủ chỉ giữ góp ý mới nhất */
  review?: InterviewAnswerReview;
};

interface Schema extends DBSchema {
  takes: { key: number; value: Omit<Take, "id"> & { id?: number }; indexes: { session: string } };
}

/** Mỗi buổi có thể nặng vài chục MB, nên chỉ giữ các buổi gần nhất. */
export const KEPT_SESSIONS = 5;

let opened: Promise<IDBPDatabase<Schema>> | null = null;
function database() {
  opened ??= openDB<Schema>("interview-videos", 1, {
    upgrade: (db) => void db.createObjectStore("takes", { keyPath: "id", autoIncrement: true }).createIndex("session", "sessionId"),
  }).catch((error) => {
    opened = null;
    throw error;
  });
  return opened;
}

/** Các lần quay của một buổi, cũ trước mới sau. */
export async function listTakes(sessionId: string): Promise<Take[]> {
  return (await (await database()).getAllFromIndex("takes", "session", sessionId)) as Take[];
}

export async function saveTake(take: Omit<Take, "id">): Promise<Take> {
  const db = await database();
  await dropOldSessions(db, take.sessionId);
  return { ...take, id: await db.add("takes", take) };
}

export async function updateTake(id: number, changes: Pick<Take, "check"> | Pick<Take, "review">) {
  const tx = (await database()).transaction("takes", "readwrite");
  const take = await tx.store.get(id);
  if (take) await tx.store.put({ ...take, ...changes });
  await tx.done;
}

export async function deleteTake(id: number) {
  await (await database()).delete("takes", id);
}

async function dropOldSessions(db: IDBPDatabase<Schema>, current: string) {
  const tx = db.transaction("takes", "readwrite");
  const newest = new Map<string, number>();
  for (let cursor = await tx.store.index("session").openKeyCursor(); cursor; cursor = await cursor.continue())
    newest.set(cursor.key, Math.max(newest.get(cursor.key) ?? 0, cursor.primaryKey));
  newest.delete(current);
  const old = [...newest].sort((a, b) => b[1] - a[1]).slice(KEPT_SESSIONS - 1);
  for (const [sessionId] of old) for (const key of await tx.store.index("session").getAllKeys(sessionId)) await tx.store.delete(key);
  await tx.done;
}

export const takesOf = (takes: Take[], index: number) => takes.filter((take) => take.index === index);
