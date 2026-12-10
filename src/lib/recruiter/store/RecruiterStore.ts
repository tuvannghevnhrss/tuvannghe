/**
 * Cửa duy nhất để UI truy cập dữ liệu. Giai đoạn 1: localStore (IndexedDB);
 * giai đoạn 2: cloudStore (Supabase) cài đặt cùng interface này.
 */
import type { QueueItem } from "../queue";
import type { Activity, Candidate, CvTextRecord, Dataset, Job, MessageTemplate, Settings, Status, Task, Interview, SourceCost } from "../types";

export type Collections = {
  jobs: Job;
  candidates: Candidate;
  templates: MessageTemplate;
  tasks: Task;
  interviews: Interview;
  sourceCosts: SourceCost;
};
export type CollectionName = keyof Collections;

/** Có id đã tồn tại → sửa các trường được truyền; không → tạo mới. */
export type Draft<K extends CollectionName> = Partial<Collections[K]>;

export type UpsertOptions = {
  /** Ghi chú / lý do khi đổi trạng thái; nội dung nhật ký khi tạo hồ sơ. */
  note?: string;
  /** Nội dung dòng nhật ký "Tạo hồ sơ" thay cho nội dung mặc định (vd "Tạo từ kho ứng viên"). */
  createdContent?: string;
};

export type ImportMode = "merge" | "replace";

export type StoreMeta = {
  lastBackupAt: string;
  lastChangeAt: string;
  createdAt: string;
  settingsDirty: boolean;
  /** Mới chỉ có dữ liệu mặc định, người dùng chưa sửa gì. */
  pristine: boolean;
};

/**
 * Vùng nháp cục bộ của hàng chờ phân tích CV. Cố ý tách khỏi dữ liệu tuyển dụng: không thông báo thay đổi,
 * không nằm trong exportAll/importAll và không vào file sao lưu (chứa nội dung CV chưa duyệt).
 */
export interface QueueStorage {
  list(): Promise<unknown[]>;
  put(items: QueueItem[]): Promise<void>;
  remove(ids: string[]): Promise<void>;
  clear(): Promise<void>;
}

/**
 * Nội dung chữ của CV đã lưu để chấm lại cho vị trí khác. Cục bộ, tách khỏi dữ liệu tuyển dụng:
 * không thông báo thay đổi, không có trong exportAll/importAll; chỉ vào file sao lưu khi người dùng chọn.
 */
export interface CvTextStorage {
  list(): Promise<CvTextRecord[]>;
  get(personKey: string): Promise<CvTextRecord | undefined>;
  put(record: CvTextRecord): Promise<void>;
  remove(personKeys: string[]): Promise<void>;
  clear(): Promise<void>;
}

/** Thay đổi áp dụng chung cho nhiều hồ sơ cùng lúc. */
export type BulkChange = {
  status?: Status;
  /** Lý do / ghi chú chung cho lần đổi trạng thái. */
  note?: string;
  owner?: string;
  hidden?: boolean;
  /** Nội dung tin đã gửi, theo từng hồ sơ (id → nội dung); ghi thành dòng "Gửi tin". */
  messages?: Record<string, string>;
};

/** Đủ thông tin để hoàn tác một thao tác hàng loạt. */
export type BulkUndo = { before: Candidate[]; activityIds: string[] };

export interface RecruiterStore {
  readonly queue: QueueStorage;
  readonly cvTexts: CvTextStorage;

  list<K extends CollectionName>(name: K, options?: { includeHidden?: boolean }): Promise<Collections[K][]>;
  get<K extends CollectionName>(name: K, id: string): Promise<Collections[K] | undefined>;
  /** Với candidates: tự ghi nhật ký tạo hồ sơ, sửa thông tin và đổi trạng thái. */
  upsert<K extends CollectionName>(name: K, draft: Draft<K>, options?: UpsertOptions): Promise<Collections[K]>;
  softDelete(name: CollectionName, id: string): Promise<void>;
  /** Tạo nhiều hồ sơ trong một giao dịch, mỗi hồ sơ một dòng nhật ký "Tạo hồ sơ" với nội dung createdContent. */
  createCandidates(drafts: Draft<"candidates">[], createdContent: string): Promise<Candidate[]>;
  /**
   * Ẩn danh hóa mọi hồ sơ của một người (kể cả hồ sơ đã ẩn khỏi danh sách): xóa họ tên, SĐT, email, link CV, ghi chú tự do,
   * nội dung CV đã lưu và nội dung nhật ký / nhận xét phỏng vấn; giữ vị trí, nguồn, trạng thái, ngày, điểm. KHÔNG hoàn tác được.
   * Trả về số hồ sơ đã ẩn danh.
   */
  anonymizePerson(personKey: string, reason: "expired" | "refused" | "requested"): Promise<number>;
  /** Gia hạn lưu hồ sơ của một người thêm số tháng kể từ hôm nay; ghi nhật ký kèm lý do. Trả về ngày hết hạn mới. */
  extendRetention(personKey: string, months: number, reason: string): Promise<string>;
  /** Áp dụng một thay đổi cho nhiều hồ sơ trong một giao dịch, ghi nhật ký từng hồ sơ. count = số hồ sơ thật sự đổi. */
  bulkUpdate(ids: string[], change: BulkChange): Promise<{ count: number; undo: BulkUndo }>;
  /** Khôi phục các hồ sơ về bản trước thao tác và xóa các dòng nhật ký thao tác đã tạo. */
  undoBulk(undo: BulkUndo): Promise<void>;

  listActivities(candidateId?: string): Promise<Activity[]>;
  /** Ghi chú nhanh hoặc "đã gửi tin"; đồng thời cập nhật updatedAt của hồ sơ. */
  addActivity(input: { candidateId: string; type: "message" | "note" | "contact"; content: string }): Promise<Activity>;

  getSettings(): Promise<Settings>;
  saveSettings(patch: Partial<Settings>): Promise<Settings>;

  getMeta(): Promise<StoreMeta>;
  markBackedUp(): Promise<void>;

  /** Toàn bộ dữ liệu, gồm cả bản ghi đã ẩn. */
  exportAll(): Promise<Dataset>;
  /**
   * "Gộp" luôn giữ ẩn danh cho người đã ẩn danh ở bất kỳ bên nào. "Thay thế" cũng giữ ẩn danh những người đã ẩn danh trên máy này,
   * trừ khi restoreAnonymized (người dùng chọn rõ, chấp nhận khôi phục dữ liệu cá nhân từ file cũ).
   */
  importAll(data: Dataset, mode: ImportMode, options?: { restoreAnonymized?: boolean }): Promise<void>;

  /**
   * Đăng ký xử lý khi tab khác (phiên bản mới hơn) cần nâng cấp CSDL: làm việc cần làm (vd lưu file liên kết lần cuối) rồi
   * kết nối sẽ được đóng (tối đa vài giây). Sau đó mọi thao tác trên store này sẽ lỗi. Trả về hàm hủy đăng ký.
   */
  onBlocking(handler: () => void | Promise<void>): () => void;
  /** Gọi lại khi dữ liệu đổi (kể cả từ tab khác). Trả về hàm hủy đăng ký. */
  subscribe(listener: () => void): () => void;
  close(): void;
}
