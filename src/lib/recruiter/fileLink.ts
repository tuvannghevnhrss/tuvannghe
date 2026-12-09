/**
 * "Liên kết file Excel" (Chrome/Edge, File System Access API): tự ghi bản sao lưu vào file
 * người dùng chọn, gộp với nội dung đang có trong file trước khi ghi như bản HTML.
 *
 * Nguyên tắc: không bao giờ ghi đè một file mà ta không đọc được trọn vẹn.
 */
import { openDB } from "idb";
import { datasetToXlsx, ExcelImportError, xlsxToDataset } from "./excel";
import type { RecruiterStore } from "./store/RecruiterStore";

/** Phần của FileSystemFileHandle mà ta dùng. */
export type LinkedFile = {
  name: string;
  getFile(): Promise<{ size: number; arrayBuffer(): Promise<ArrayBuffer> }>;
  createWritable(): Promise<{ write(data: ArrayBuffer): Promise<void>; close(): Promise<void> }>;
  queryPermission?(options: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission?(options: { mode: "readwrite" }): Promise<PermissionState>;
};

export class FileSyncError extends Error {}

export async function hasWritePermission(file: LinkedFile, ask: boolean): Promise<boolean> {
  const options = { mode: "readwrite" } as const;
  if (!file.queryPermission) return true;
  if ((await file.queryPermission(options)) === "granted") return true;
  return ask && (await file.requestPermission?.(options)) === "granted";
}

/** Chuỗi đại diện nội dung dữ liệu, để biết có thay đổi thật hay chỉ đổi thông tin phụ. */
export async function dataSignature(store: RecruiterStore): Promise<string> {
  return JSON.stringify(await store.exportAll());
}

/** Gộp file → máy, rồi ghi toàn bộ dữ liệu ra file. Trả về dấu vân tay dữ liệu vừa ghi. */
export async function syncWithFile(store: RecruiterStore, file: LinkedFile): Promise<string> {
  const current = await file.getFile();
  if (current.size > 0) {
    let content;
    try {
      content = await xlsxToDataset(await current.arrayBuffer());
    } catch (err) {
      throw new FileSyncError(err instanceof ExcelImportError ? err.message : "Không đọc được file đã liên kết.");
    }
    if (content.warnings.length) {
      throw new FileSyncError(
        `File có ${content.warnings.length} chỗ không đọc được trọn vẹn nên chưa ghi đè. Hãy dùng "Khôi phục / nhập từ Excel" để xem chi tiết.`,
      );
    }
    // gộp trong một transaction: thay đổi vừa nhập trên máy không bị mất
    await store.importAll(content.data, "merge");
  }
  const data = await store.exportAll();
  const buffer = await datasetToXlsx(data);
  try {
    const writable = await file.createWritable();
    await writable.write(buffer);
    await writable.close();
  } catch {
    throw new FileSyncError("Không ghi được file. Nếu file đang mở trong Excel, hãy đóng Excel rồi thử lại.");
  }
  await store.markBackedUp();
  return JSON.stringify(data);
}

/* ---- Nhớ file đã chọn giữa các lần mở trang ---- */

const handleDb = (userId: string) =>
  openDB(`tvn-recruiter-file-${userId}`, 1, { upgrade: (db) => void db.createObjectStore("kv") });

export async function loadLinkedFile(userId: string): Promise<LinkedFile | null> {
  try {
    const db = await handleDb(userId);
    const file = ((await db.get("kv", "file")) as LinkedFile | undefined) ?? null;
    db.close();
    return file;
  } catch {
    return null;
  }
}

export async function saveLinkedFile(userId: string, file: LinkedFile | null): Promise<void> {
  try {
    const db = await handleDb(userId);
    if (file) await db.put("kv", file, "file");
    else await db.delete("kv", "file");
    db.close();
  } catch {
    // không nhớ được thì lần sau người dùng chọn lại
  }
}
