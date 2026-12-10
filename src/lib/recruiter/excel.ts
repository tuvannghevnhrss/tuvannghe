/**
 * Xuất / nhập .xlsx, giữ nguyên tên sheet và cột của bản HTML.
 * Thư viện exceljs được nạp động để không nặng trang khi chưa cần.
 */
import type { Cell, Workbook, Worksheet } from "exceljs";
import { compareActivities } from "./candidates";
import { ACTIVITY_LABELS, ACTIVITY_TYPES, ALL_STATUSES, CHANNELS, CONSENT_STATUSES, INTERVIEW_KINDS, INTERVIEW_STATUSES, JOB_STATUSES, RECOMMENDATIONS } from "./constants";
import { datasetSchema } from "./schema";
import type { ActivityType, CvTextRecord, Dataset, ExtraColumns, Settings } from "./types";

/**
 * text | date (yyyy-mm-dd) | time (HH:mm) | stamp (yyyy-mm-dd HH:mm:ss) | phone
 * int | score (số hoặc trống) | years (chữ, ghi thành số nếu được) | flag ('x' hoặc trống)
 */
type Kind = "lines" | "names" | "json" | "text" | "date" | "time" | "stamp" | "phone" | "int" | "score" | "years" | "flag";
type Column = [header: string, field: string, kind?: Kind];

// "An" ở JD và UngVien là cột thêm cho xóa mềm; bản HTML giữ nguyên cột lạ khi lưu.
export const SHEET_COLUMNS = {
  JD: [
    ["MaVT", "id"], ["TenViTri", "title"], ["PhongBan", "department"], ["SoLuong", "headcount", "int"],
    ["HanTuyen", "deadline", "date"], ["MoTa", "description"], ["YeuCau", "requirements"],
    ["TrangThai", "status"], ["CapNhat", "updatedAt", "stamp"], ["An", "hidden", "flag"], ["NgayMo", "openedAt", "date"], ["TieuChiPV", "interviewCriteria", "lines"],
  ],
  UngVien: [
    ["MaUV", "id"], ["HoTen", "fullName"], ["SDT", "phone", "phone"], ["Email", "email"], ["MaVT", "jobId"],
    ["ViTri", "jobTitle"], ["Nguon", "source"], ["NguoiPhuTrach", "owner"], ["TrangThai", "status"],
    ["NgayNhanCV", "receivedDate", "date"], ["DiemAI", "aiScore", "score"], ["XepLoai", "aiGrade"],
    ["SoNamKN", "yearsExp", "years"], ["KyNang", "skills"], ["CongTyGanNhat", "recentCompany"],
    ["TomTatAI", "aiSummary"], ["DiemManh", "strengths"], ["CanLamRo", "toClarify"],
    ["DanhGiaYeuCau", "requirementCheck"], ["CauHoiPV", "interviewQuestions"], ["NhanXetHR", "hrNote"],
    ["TenFileCV", "cvFileName"], ["LinkCV", "cvLink"], ["NgayPV", "interviewDate", "date"],
    ["GioPV", "interviewTime", "time"], ["DiaDiemPV", "interviewPlace"], ["NguoiPV", "interviewer"],
    ["KetQuaPV", "interviewResult"], ["NgayGuiOffer", "offerDate", "date"], ["MucLuongOffer", "offerSalary"],
    ["HanPhanHoi", "offerDeadline", "date"], ["NgayNhanViec", "startDate", "date"], ["LyDo", "reason"],
    ["GhiChu", "note"], ["NgayTao", "createdAt", "stamp"], ["CapNhat", "updatedAt", "stamp"], ["An", "hidden", "flag"],
    ["MaNguoi", "personKey"], ["LuongMongMuon", "expectedSalary"], ["LuongMongMuonSo", "expectedSalaryValue", "score"],
    ["LuongOfferSo", "offerSalaryValue", "score"], ["NgayHetThuViec", "probationEndDate", "date"], ["GhiChuThuViec", "probationNote"],
    ["DongYXuLyDuLieu", "consentStatus"], ["NgayDongY", "consentDate", "date"], ["GhiChuDongY", "consentNote"],
    ["GiaHanLuuDen", "retentionUntil", "date"], ["NgayAnDanh", "anonymizedAt", "stamp"],
  ],
  LichSu: [
    ["MaLS", "id"], ["MaUV", "candidateId"], ["ThoiGian", "at", "stamp"], ["HanhDong", "type"],
    ["TuTrangThai", "fromStatus"], ["DenTrangThai", "toStatus"], ["NoiDung", "content"], ["NguoiThucHien", "by"], ["DaAnDanh", "redacted", "flag"], ["DaHuy", "voided", "flag"], ["NgayHuy", "voidedAt", "stamp"],
  ],
  PhongVan: [
    ["MaPV", "id"], ["MaUV", "candidateId"], ["Vong", "round", "int"], ["LoaiVong", "kind"], ["NgayPV", "date", "date"],
    ["GioPV", "time", "time"], ["ThoiLuongPhut", "durationMin", "int"], ["DiaDiem", "place"], ["NguoiPV", "interviewers", "names"],
    ["TrangThai", "status"], ["DiemTieuChi", "scores", "json"], ["DiemChung", "overall", "score"], ["KetLuan", "recommendation"],
    ["NhanXet", "comment"], ["SoLanDoiLich", "sequence", "int"], ["CapNhat", "updatedAt", "stamp"], ["An", "hidden", "flag"],
  ],
  ChiPhi: [
    ["MaCP", "id"], ["Nguon", "source"], ["Thang", "month"], ["MaVT", "jobId"], ["SoTien", "amount", "int"], ["GhiChu", "note"],
    ["CapNhat", "updatedAt", "stamp"], ["An", "hidden", "flag"],
  ],
  CongViec: [
    ["MaCV", "id"], ["MaUV", "candidateId"], ["TieuDe", "title"], ["NgayHen", "dueDate", "date"], ["GioHen", "dueTime", "time"],
    ["HoanThanh", "done", "flag"], ["NgayHoanThanh", "doneAt", "stamp"], ["NguoiThucHien", "assignee"], ["NguoiTao", "createdBy"],
    ["CapNhat", "updatedAt", "stamp"], ["An", "hidden", "flag"],
  ],
  MauTin: [
    ["MaMau", "id"], ["TenMau", "name"], ["Kenh", "channel"], ["TieuDe", "subject"], ["NoiDung", "body"],
    ["ChuyenTrangThai", "moveToStatus"], ["An", "hidden", "flag"], ["CapNhat", "updatedAt", "stamp"],
  ],
} satisfies Record<string, Column[]>;

type SheetName = keyof typeof SHEET_COLUMNS;

const SETTING_KEYS = [
  ["CongTy", "companyName"],
  ["SDTLienHe", "contactPhone"],
  ["EmailLienHe", "contactEmail"],
  ["DiaChi", "defaultPlace"],
  ["MauThuOffer", "offerLetterTemplate"],
  ["NguoiKy", "signerName"],
  ["ChucVuNguoiKy", "signerTitle"],
] as const;
const LIST_KEYS = [
  ["Nguon", "sources"],
  ["NhanVien", "staff"],
] as const;

const WIDE = new Set(["MoTa", "YeuCau", "NoiDung", "TomTatAI", "DiemManh", "CanLamRo", "CauHoiPV", "DanhGiaYeuCau", "NhanXetHR", "KyNang"]);
const CELL_LIMIT = 32_767;

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

export class ExcelImportError extends Error {}

async function newWorkbook(): Promise<Workbook> {
  const mod = await import("exceljs");
  const ExcelJS = mod.default ?? mod;
  return new ExcelJS.Workbook();
}

/* ------------------------------ Xuất ------------------------------ */

type CellOut = string | number;

function toCell(value: unknown, kind: Kind = "text"): CellOut {
  if (value == null) return "";
  if (kind === "flag") return value ? "x" : "";
  if (kind === "lines" || kind === "names") return Array.isArray(value) ? value.join(kind === "lines" ? "\n" : "; ").slice(0, CELL_LIMIT) : "";
  if (kind === "json") return JSON.stringify(value ?? []).slice(0, CELL_LIMIT);
  if (typeof value === "number") return value;
  const s = String(value);
  if (kind === "years" && s !== "" && String(Number(s)) === s) return Number(s);
  return s.slice(0, CELL_LIMIT);
}

function addSheet(wb: Workbook, name: string, headers: string[], rows: CellOut[][]) {
  const ws = wb.addWorksheet(name);
  ws.addRow(headers);
  for (const row of rows) ws.addRow(row);
  headers.forEach((h, i) => {
    ws.getColumn(i + 1).width = WIDE.has(h) ? 40 : Math.max(12, h.length + 2);
  });
  ws.getRow(1).font = { bold: true };
}

function addRecords(wb: Workbook, name: SheetName, records: object[]) {
  const columns = SHEET_COLUMNS[name] as Column[];
  const known = new Set(columns.map(([h]) => h));
  const list = records as (Record<string, unknown> & { extra?: ExtraColumns })[];
  const extras = [...new Set(list.flatMap((r) => Object.keys(r.extra ?? {})))].filter((h) => !known.has(h));
  addSheet(
    wb,
    name,
    [...columns.map(([h]) => h), ...extras],
    list.map((r) => [
      ...columns.map(([, field, kind]) =>
        field === "type" ? ACTIVITY_LABELS[r.type as ActivityType] : toCell(r[field], kind),
      ),
      ...extras.map((h) => toCell(r.extra?.[h])),
    ]),
  );
}

function settingRows(settings: Settings): CellOut[][] {
  return [
    ...SETTING_KEYS.map(([key, field]) => [key, settings[field]]),
    ...LIST_KEYS.flatMap(([key, field]) => settings[field].map((v) => [key, v])),
    ["LuuNoiDungCV", settings.saveCvText ? "1" : "0"],
    ["SoNgayThuViec", String(settings.probationDays)],
    ["SoThangLuuHoSo", String(settings.retentionMonths)],
    ...Object.entries(settings.importMappings).map(([source, map]) => ["GhepCot", JSON.stringify([source, map])]),
    ...(settings.extra ?? []).map((r) => [r.type, r.value]),
  ];
}

export type ExportOptions = {
  /** Kèm nội dung chữ của CV (sheet NoiDungCV). Mặc định không kèm vì đây là dữ liệu cá nhân chưa duyệt. */
  cvTexts?: CvTextRecord[];
};

export async function datasetToXlsx(data: Dataset, options: ExportOptions = {}): Promise<ArrayBuffer> {
  const wb = await newWorkbook();
  addRecords(wb, "JD", data.jobs);
  addRecords(wb, "UngVien", data.candidates);
  addRecords(wb, "LichSu", data.activities);
  addRecords(wb, "MauTin", data.templates);
  addRecords(wb, "CongViec", data.tasks);
  addRecords(wb, "PhongVan", data.interviews);
  addRecords(wb, "ChiPhi", data.sourceCosts);
  addSheet(wb, "CaiDat", ["Loai", "GiaTri"], settingRows(data.settings));
  if (options.cvTexts?.length) {
    addSheet(wb, "NoiDungCV", ["MaNguoi", "TenFileCV", "NgayLuu", "NoiDung"], options.cvTexts.map((c) => [c.personKey, c.fileName, c.savedAt, toCell(c.text)]));
  }
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

/** Danh sách gọn các hồ sơ đang chọn (một sheet), để gửi hoặc in. */
export async function candidatesToXlsx(list: Dataset["candidates"]): Promise<ArrayBuffer> {
  const wb = await newWorkbook();
  addSheet(
    wb,
    "UngVienChon",
    ["HoTen", "SDT", "Email", "ViTri", "TrangThai", "DiemAI", "PhuTrach"],
    list.map((c) => [toCell(c.fullName), toCell(c.phone), toCell(c.email), toCell(c.jobTitle), toCell(c.status), c.aiScore ?? "", toCell(c.owner)]),
  );
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

/* ------------------------------ Nhập ------------------------------ */

type Raw = string | number | boolean | Date;

const pad = (n: number) => String(n).padStart(2, "0");

/** Quy mọi kiểu ô của exceljs (rich text, link, công thức…) về giá trị đơn. */
function rawValue(value: unknown): Raw {
  if (value == null) return "";
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value;
  if (typeof value !== "object") return value as Raw;
  const v = value as { richText?: { text: string }[]; text?: unknown; result?: unknown };
  if (v.richText) return v.richText.map((t) => t.text).join("");
  if (v.text !== undefined) return rawValue(v.text);
  if (v.result !== undefined) return rawValue(v.result);
  return "";
}

// exceljs trả ngày giờ của Excel dưới dạng UTC đúng bằng giờ hiển thị trên bảng tính
const utcDate = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const utcTime = (d: Date) => `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
const fromSerial = (n: number) => new Date(Math.round((n - 25_569) * 86_400) * 1000);

function toText(raw: Raw, kind: Kind): string {
  if (kind === "time") {
    if (raw instanceof Date) return utcTime(raw);
    if (typeof raw === "number" && raw >= 0 && raw < 1) return utcTime(fromSerial(25_569 + raw));
  }
  if (raw instanceof Date) {
    return kind === "stamp" ? `${utcDate(raw)} ${utcTime(raw)}:${pad(raw.getUTCSeconds())}` : utcDate(raw);
  }
  if (typeof raw === "number") {
    if ((kind === "date" || kind === "stamp") && raw > 20_000 && raw < 80_000) return toText(fromSerial(raw), kind);
    // Excel làm mất số 0 đầu khi gõ SĐT như một con số
    if (kind === "phone" && /^[1-9]\d{8,9}$/.test(String(raw))) return `0${raw}`;
  }
  const s = String(raw);
  if (kind === "date") {
    const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  }
  return s;
}

type Row = { cells: Map<string, Raw>; number: number };

function readRows(ws: Worksheet | undefined): Row[] {
  if (!ws) return [];
  const headers: string[] = [];
  ws.getRow(1).eachCell((cell: Cell, i) => (headers[i] = String(rawValue(cell.value)).trim()));
  const rows: Row[] = [];
  ws.eachRow((row, number) => {
    if (number === 1) return;
    const cells = new Map<string, Raw>();
    headers.forEach((h, i) => h && cells.set(h, rawValue(row.getCell(i).value)));
    if ([...cells.values()].some((v) => v !== "")) rows.push({ cells, number });
  });
  return rows;
}

function readRecords(wb: Workbook, name: SheetName, warnings: string[]) {
  const columns = SHEET_COLUMNS[name] as Column[];
  const known = new Set(columns.map(([h]) => h));
  const byId = new Map<string, Record<string, unknown>>();
  let missingId = 0;
  let duplicated = 0;

  for (const { cells, number } of readRows(wb.getWorksheet(name))) {
    const record: Record<string, unknown> = { __row: number };
    for (const [header, field, kind = "text"] of columns) {
      const raw = cells.get(header) ?? "";
      if (kind === "flag") record[field] = String(raw).trim() !== "";
      else if (kind === "lines") record[field] = String(raw).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      else if (kind === "names") record[field] = String(raw).split(/[;\n]/).map((s) => s.trim()).filter(Boolean);
      else if (kind === "json") {
        try {
          const parsed = JSON.parse(String(raw) || "[]");
          record[field] = Array.isArray(parsed) ? parsed : [];
        } catch {
          record[field] = [];
        }
      }
      else if (kind === "int") record[field] = Math.max(0, Math.trunc(Number(raw) || 0));
      else if (kind === "score") record[field] = raw === "" || Number.isNaN(Number(raw)) ? null : Number(raw);
      else record[field] = toText(raw, kind);
    }
    const extra: ExtraColumns = {};
    for (const [header, raw] of cells) {
      if (!known.has(header) && raw !== "") extra[header] = raw instanceof Date ? utcDate(raw) : raw;
    }
    if (Object.keys(extra).length) record.extra = extra;

    const id = record.id as string;
    if (!id) missingId++;
    else {
      if (byId.has(id)) duplicated++;
      byId.set(id, record);
    }
  }
  if (missingId) warnings.push(`Sheet ${name}: bỏ qua ${missingId} dòng không có mã.`);
  if (duplicated) warnings.push(`Sheet ${name}: ${duplicated} dòng trùng mã, lấy dòng sau cùng.`);
  return [...byId.values()];
}

/** Giá trị ngoài danh sách cho phép → thay bằng mặc định và báo cho người dùng. */
function restrict(
  records: Record<string, unknown>[],
  field: string,
  allowed: readonly string[],
  fallback: string,
  label: string,
  warnings: string[],
) {
  for (const r of records) {
    const value = String(r[field] ?? "").trim();
    if (!value) r[field] = fallback;
    else if (allowed.includes(value)) r[field] = value;
    else {
      warnings.push(`${label} dòng ${r.__row}: "${value}" không hợp lệ, đổi thành "${fallback || "(trống)"}".`);
      r[field] = fallback;
    }
  }
}

function readSettings(wb: Workbook): Settings {
  const settings: Settings = {
    companyName: "",
    contactPhone: "",
    contactEmail: "",
    defaultPlace: "",
    sources: [],
    staff: [],
    currentUserName: "",
    saveCvText: true,
    importMappings: {},
    probationDays: 60,
    retentionMonths: 12,
    offerLetterTemplate: "",
    signerName: "",
    signerTitle: "",
    logoDataUrl: "",
  };
  const extra: { type: string; value: string }[] = [];
  for (const { cells } of readRows(wb.getWorksheet("CaiDat"))) {
    const type = String(cells.get("Loai") ?? "").trim();
    if (!type) continue;
    const value = toText(cells.get("GiaTri") ?? "", "text");
    if (type === "GhepCot") {
      try {
        const [source, map] = JSON.parse(value) as [string, Record<string, string>];
        if (typeof source === "string" && map && typeof map === "object") settings.importMappings[source] = map;
      } catch {
        // dòng cấu hình hỏng: bỏ qua
      }
      continue;
    }
    if (type === "SoThangLuuHoSo") {
      const n = Number(value);
      if (Number.isFinite(n) && n >= 1 && n <= 120) settings.retentionMonths = Math.trunc(n);
      continue;
    }
    if (type === "SoNgayThuViec") {
      const n = Number(value);
      if (Number.isFinite(n) && n >= 0 && n <= 365) settings.probationDays = Math.trunc(n);
      continue;
    }
    if (type === "LuuNoiDungCV") {
      settings.saveCvText = value !== "0";
      continue;
    }
    const single = SETTING_KEYS.find(([key]) => key === type);
    const list = LIST_KEYS.find(([key]) => key === type);
    if (single) settings[single[1]] = value;
    else if (list) {
      if (value) settings[list[1]].push(value);
    } else extra.push({ type, value });
  }
  if (extra.length) settings.extra = extra;
  return settings;
}

export async function xlsxToDataset(buffer: ArrayBuffer): Promise<{ data: Dataset; warnings: string[]; cvTexts: CvTextRecord[] }> {
  const wb = await newWorkbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    throw new ExcelImportError("Không đọc được file. Hãy chọn đúng file Excel .xlsx.");
  }
  if (!["JD", "UngVien", "CaiDat"].some((name) => wb.getWorksheet(name))) {
    throw new ExcelImportError("File này không phải dữ liệu tuyển dụng (thiếu các sheet JD, UngVien, CaiDat).");
  }

  const warnings: string[] = [];
  const jobs = readRecords(wb, "JD", warnings);
  const candidates = readRecords(wb, "UngVien", warnings);
  const activities = readRecords(wb, "LichSu", warnings);
  const templates = readRecords(wb, "MauTin", warnings);
  const tasks = readRecords(wb, "CongViec", warnings);
  const interviews = readRecords(wb, "PhongVan", warnings);
  const sourceCosts = readRecords(wb, "ChiPhi", warnings);

  restrict(jobs, "status", JOB_STATUSES, "Đang tuyển", "Sheet JD", warnings);
  restrict(candidates, "status", ALL_STATUSES, "Mới", "Sheet UngVien", warnings);
  restrict(candidates, "aiGrade", ["A", "B", "C"], "", "Sheet UngVien", warnings);
  restrict(templates, "channel", CHANNELS, "Email", "Sheet MauTin", warnings);
  restrict(candidates, "consentStatus", CONSENT_STATUSES, "Chưa xác nhận", "Sheet UngVien", warnings);
  restrict(interviews, "kind", INTERVIEW_KINDS, "Khác", "Sheet PhongVan", warnings);
  restrict(interviews, "status", INTERVIEW_STATUSES, "Đã hẹn", "Sheet PhongVan", warnings);
  restrict(interviews, "recommendation", RECOMMENDATIONS, "", "Sheet PhongVan", warnings);
  restrict(templates, "moveToStatus", ALL_STATUSES, "", "Sheet MauTin", warnings);
  restrict(activities, "fromStatus", ALL_STATUSES, "", "Sheet LichSu", warnings);
  restrict(activities, "toStatus", ALL_STATUSES, "", "Sheet LichSu", warnings);

  for (const a of activities) {
    const label = String(a.type).trim();
    const type = ACTIVITY_TYPES.find((t) => ACTIVITY_LABELS[t] === label);
    a.type = type ?? "note";
    if (!type && label) a.content = [label, a.content].filter(Boolean).join(": ");
  }

  // zod bỏ trường tạm __row
  const data = datasetSchema.parse({ jobs, candidates, activities, templates, tasks, interviews, sourceCosts, settings: readSettings(wb) });
  data.activities.sort(compareActivities);
  // nội dung CV chỉ có khi file được sao lưu kèm; bỏ dòng không có mã người hoặc không có chữ
  const cvTexts = readRows(wb.getWorksheet("NoiDungCV"))
    .map(({ cells }) => ({
      personKey: toText(cells.get("MaNguoi") ?? "", "text").trim(),
      fileName: toText(cells.get("TenFileCV") ?? "", "text"),
      savedAt: toText(cells.get("NgayLuu") ?? "", "stamp"),
      text: toText(cells.get("NoiDung") ?? "", "text"),
    }))
    .filter((c) => c.personKey && c.text.trim());
  return { data, warnings, cvTexts };
}
