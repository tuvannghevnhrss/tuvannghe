/**
 * Nhập ứng viên từ file Excel / CSV tải từ trang tuyển dụng (TopCV, VietnamWorks…): hàm thuần.
 * Dữ liệu vào là bảng chữ (mảng các dòng); đọc file nằm ở readSheetRows / parseCsv.
 */
import { MAX_IMPORT_BYTES } from "./excel";
import { personKeyOf } from "./people";
import type { Candidate, Job } from "./types";

export { MAX_IMPORT_BYTES };

/** Mỗi lần nhập tối đa số dòng này. */
export const IMPORT_MAX_ROWS = 2000;

type FieldSpec = {
  key: string;
  label: string;
  /** Tên cột (đã chuẩn hóa) khớp nguyên văn. */
  exact: string[];
  /** Tên cột chứa nguyên cụm này (chỉ dùng khi chưa khớp nguyên văn). */
  has: string[];
};

export const IMPORT_FIELDS = [
  { key: "fullName", label: "Họ tên *", exact: ["ho ten", "ho va ten", "ten", "ten ung vien", "full name", "fullname", "name", "candidate name", "candidate", "ung vien"], has: ["ho ten", "full name", "ten ung vien", "candidate name"] },
  { key: "phone", label: "SĐT", exact: ["sdt", "so dt", "dien thoai", "so dien thoai", "phone", "mobile", "phone number", "tel", "mobile phone"], has: ["dien thoai", "phone", "mobile", "sdt"] },
  { key: "email", label: "Email", exact: ["email", "e mail", "mail", "dia chi email", "email address"], has: ["email", "e mail"] },
  { key: "jobTitle", label: "Vị trí ứng tuyển", exact: ["vi tri", "vi tri ung tuyen", "vi tri tuyen dung", "job title", "position", "applied position", "job", "ten tin tuyen dung", "chuc danh"], has: ["vi tri", "job title", "position", "chuc danh"] },
  { key: "source", label: "Nguồn", exact: ["nguon", "nguon cv", "source", "kenh"], has: ["nguon", "source"] },
  { key: "appliedDate", label: "Ngày ứng tuyển", exact: ["ngay", "ngay ung tuyen", "ngay nop", "ngay nop cv", "ngay nhan cv", "applied", "applied date", "apply date", "date applied", "ngay apply"], has: ["ngay ung tuyen", "ngay nop", "ngay nhan", "applied", "apply date"] },
  { key: "cvLink", label: "Link CV", exact: ["cv", "link cv", "cv link", "cv url", "duong dan cv", "file cv", "link ho so", "resume", "resume link"], has: ["link cv", "cv link", "cv url", "duong dan", "resume"] },
  { key: "yearsExp", label: "Kinh nghiệm", exact: ["kinh nghiem", "so nam kinh nghiem", "nam kinh nghiem", "experience", "years of experience", "years exp"], has: ["kinh nghiem", "experience"] },
  { key: "expectedSalary", label: "Lương mong muốn", exact: ["luong", "luong mong muon", "muc luong mong muon", "expected salary", "salary expectation", "muc luong", "salary"], has: ["luong mong muon", "expected salary", "salary", "luong"] },
  { key: "note", label: "Ghi chú", exact: ["ghi chu", "note", "notes", "nhan xet", "comment", "comments"], has: ["ghi chu", "note", "nhan xet"] },
  { key: "consentStatus", label: "Đồng ý xử lý dữ liệu", exact: ["dong y", "dong y xu ly du lieu", "dong y luu ho so", "consent", "gdpr consent"], has: ["dong y", "consent"] },
  { key: "cvText", label: "Nội dung CV", exact: ["noi dung cv", "cv text", "cv content", "tom tat cv", "cv noi dung"], has: ["noi dung cv", "cv text", "cv content"] },
] as const satisfies readonly FieldSpec[];

export type ImportField = (typeof IMPORT_FIELDS)[number]["key"];
/** Trường → tên cột trong file (theo tên để áp dụng lại cho file sau, dù thứ tự cột khác). */
export type Mapping = Partial<Record<ImportField, string>>;
export type Table = string[][];

/** Bỏ dấu, chữ thường, chỉ giữ chữ và số cách nhau một dấu cách. */
export function normalizeHeader(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const cell = (v: string | undefined) => (v ?? "").trim();
const isNumeric = (s: string) => /^[\d\s.,/:-]+$/.test(s);

/** Dòng tiêu đề: dòng đầu tiên (trong 10 dòng đầu) có từ 3 ô chữ trở lên; -1 nếu không có. */
export function findHeaderRow(rows: Table): number {
  const limit = Math.min(10, rows.length);
  for (let i = 0; i < limit; i++) {
    if (rows[i].filter((v) => cell(v) && !isNumeric(cell(v))).length >= 3) return i;
  }
  return -1;
}

/** Danh sách tên cột (bỏ ô trống và trùng, giữ thứ tự). */
export function headerNames(row: string[] | undefined): string[] {
  return [...new Set((row ?? []).map(cell).filter(Boolean))];
}

const hasPhrase = (header: string, phrase: string) => ` ${header} `.includes(` ${phrase} `);

/** Đoán ghép cột theo tên cột tiếng Việt / Anh (không phân biệt dấu). Mỗi cột chỉ dùng cho một trường. */
export function guessMapping(headers: string[]): Mapping {
  const norm = headers.map((h) => ({ name: h, key: normalizeHeader(h) }));
  const used = new Set<string>();
  const mapping: Mapping = {};
  const take = (field: ImportField, pick: (h: { key: string }) => boolean) => {
    const found = norm.find((h) => !used.has(h.name) && h.key && pick(h));
    if (found) {
      used.add(found.name);
      mapping[field] = found.name;
    }
  };
  for (const f of IMPORT_FIELDS) take(f.key, (h) => (f.exact as readonly string[]).includes(h.key));
  for (const f of IMPORT_FIELDS) {
    if (!mapping[f.key]) take(f.key, (h) => (f.has as readonly string[]).some((p) => hasPhrase(h.key, p)));
  }
  return mapping;
}

/** Bộ ghép đã lưu cho nguồn (chỉ giữ cột còn có trong file) + đoán thêm cho trường còn thiếu. */
export function applySavedMapping(headers: string[], saved: Mapping | undefined): Mapping {
  const guessed = guessMapping(headers);
  if (!saved) return guessed;
  const result: Mapping = {};
  const used = new Set<string>();
  for (const f of IMPORT_FIELDS) {
    const name = saved[f.key];
    if (name && headers.includes(name) && !used.has(name)) {
      result[f.key] = name;
      used.add(name);
    }
  }
  for (const f of IMPORT_FIELDS) {
    const name = guessed[f.key];
    if (!result[f.key] && name && !used.has(name)) {
      result[f.key] = name;
      used.add(name);
    }
  }
  return result;
}

/* ------------------------------ Đọc file ------------------------------ */

/** Đọc CSV: tự nhận dấu phân cách , ; hoặc tab; bỏ BOM; hỗ trợ ô đặt trong dấu nháy. */
export function parseCsv(input: string): Table {
  const text = input.replace(/^﻿/, "");
  const lines = text.split(/\r\n|\n|\r/).filter((l) => l.trim());
  // đếm dấu phân cách ngoài dấu nháy trong vài dòng đầu
  const counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0 };
  for (const line of lines.slice(0, 5)) {
    let quoted = false;
    for (const ch of line) {
      if (ch === '"') quoted = !quoted;
      else if (!quoted && ch in counts) counts[ch]++;
    }
  }
  const delimiter = (Object.keys(counts) as string[]).reduce((best, d) => (counts[d] > counts[best] ? d : best), ",");

  const rows: Table = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const endRow = () => {
    row.push(field);
    field = "";
    rows.push(row); // giữ cả dòng trống để số dòng khớp với file gốc
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else field += ch;
  }
  if (field !== "" || row.length) endRow();
  return rows;
}

const pad = (n: number) => String(n).padStart(2, "0");
const fromSerial = (n: number) => new Date(Math.round((n - 25_569) * 86_400) * 1000);

/** Đọc sheet đầu tiên của file .xlsx thành bảng chữ. Công thức lấy kết quả; ngày thành YYYY-MM-DD. */
export async function readSheetRows(buffer: ArrayBuffer): Promise<Table> {
  const mod = await import("exceljs");
  const wb = new (mod.default ?? mod).Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const rows: Table = [];
  ws.eachRow({ includeEmpty: true }, (row, number) => {
    const out: string[] = [];
    row.eachCell({ includeEmpty: true }, (c, col) => {
      out[col - 1] = cellText(c.value);
    });
    rows[number - 1] = Array.from(out, (v) => v ?? "");
  });
  return Array.from(rows, (r) => r ?? []);
}

function cellText(value: unknown): string {
  if (value == null) return "";
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
  if (typeof value !== "object") return String(value);
  const v = value as { richText?: { text: string }[]; text?: unknown; result?: unknown };
  if (v.richText) return v.richText.map((t) => t.text).join("");
  if (v.text !== undefined) return cellText(v.text);
  if (v.result !== undefined) return cellText(v.result);
  return "";
}

/* ------------------------------ Dòng dữ liệu ------------------------------ */

export type ImportRow = { line: number; values: Partial<Record<ImportField, string>> };

/** Lấy các dòng dưới dòng tiêu đề theo bộ ghép cột; tối đa IMPORT_MAX_ROWS dòng. */
export function extractRows(table: Table, headerRow: number, mapping: Mapping): { rows: ImportRow[]; skipped: number } {
  const headers = (table[headerRow] ?? []).map(cell);
  const index = new Map<ImportField, number>();
  for (const f of IMPORT_FIELDS) {
    const name = mapping[f.key];
    const i = name ? headers.indexOf(name) : -1;
    if (i >= 0) index.set(f.key, i);
  }
  const rows: ImportRow[] = [];
  let skipped = 0;
  for (let r = headerRow + 1; r < table.length; r++) {
    const line = table[r] ?? [];
    if (!line.some((v) => cell(v))) continue;
    if (rows.length >= IMPORT_MAX_ROWS) {
      skipped++;
      continue;
    }
    const values: ImportRow["values"] = {};
    for (const [key, i] of index) values[key] = cell(line[i]);
    rows.push({ line: r + 1, values });
  }
  return { rows, skipped };
}

/** Ngày trong file → YYYY-MM-DD; "" nếu không đọc được. Ngày/tháng/năm theo cách viết của Việt Nam. */
export function parseDateCell(raw: string | undefined): string {
  const s = cell(raw);
  if (!s) return "";
  const valid = (y: number, m: number, d: number) => {
    const date = new Date(Date.UTC(y, m - 1, d));
    return y >= 1990 && y <= 2100 && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : "";
  };
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (m) return valid(+m[3], +m[2], +m[1]);
  if (/^\d{5}(\.\d+)?$/.test(s) && +s > 20_000 && +s < 80_000) {
    const d = fromSerial(Math.floor(+s));
    return valid(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  return "";
}

export type RowKind = "ok" | "missingName" | "duplicate";
export type ClassifiedRow = ImportRow & { kind: RowKind; duplicateOf?: "existing" | "file" };

/** Phân loại từng dòng: hợp lệ / thiếu tên / trùng với hồ sơ đang có hoặc với dòng trước trong file. */
export function classifyRows(rows: ImportRow[], existing: Pick<Candidate, "personKey" | "phone" | "email" | "id" | "hidden">[]): ClassifiedRow[] {
  const known = new Set(existing.filter((c) => !c.hidden).map((c) => c.personKey || personKeyOf(c)));
  const inFile = new Set<string>();
  return rows.map((row) => {
    if (!cell(row.values.fullName)) return { ...row, kind: "missingName" };
    const key = personKeyOf({ phone: row.values.phone ?? "", email: row.values.email ?? "", id: `dong-${row.line}` });
    // không có SĐT lẫn email thì không đủ căn cứ để coi là trùng
    if (key.startsWith("i:")) return { ...row, kind: "ok" };
    const duplicateOf = known.has(key) ? "existing" : inFile.has(key) ? "file" : undefined;
    inFile.add(key);
    return duplicateOf ? { ...row, kind: "duplicate", duplicateOf } : { ...row, kind: "ok" };
  });
}

export type DuplicatePolicy = "skip" | "create";

export function matchJob(title: string, jobs: Pick<Job, "id" | "title">[]): string {
  const key = normalizeHeader(title);
  if (!key) return "";
  const exact = jobs.find((j) => normalizeHeader(j.title) === key);
  if (exact) return exact.id;
  const partial = jobs.filter((j) => {
    const t = normalizeHeader(j.title);
    return t.length >= 4 && (key.includes(t) || t.includes(key));
  });
  return partial.length === 1 ? partial[0].id : "";
}

export type ImportContext = {
  jobId: string;
  jobs: Pick<Job, "id" | "title">[];
  source: string;
  owner: string;
  today: string;
  policy: DuplicatePolicy;
  /** Dùng cột "Vị trí ứng tuyển" khi khớp tên một vị trí đã có; không khớp thì dùng vị trí đã chọn. */
  jobFromColumn: boolean;
};

/** "Đồng ý", "có", "yes", "x"… → Đã đồng ý; "Từ chối", "không"… → Từ chối; còn lại (kể cả trống) → Chưa xác nhận. */
export function parseConsent(raw: string | undefined): "Đã đồng ý" | "Chưa xác nhận" | "Từ chối" {
  const v = normalizeHeader(raw ?? "");
  if (!v) return "Chưa xác nhận";
  if (/^(khong|tu choi|no|n|0|false|refused)/.test(v)) return "Từ chối";
  if (/^(dong y|co|yes|y|x|1|true|ok|agree|da dong y)/.test(v)) return "Đã đồng ý";
  return "Chưa xác nhận";
}

export type PlannedImport = { line: number; draft: Partial<Candidate>; cvText: string };

/** Hồ sơ sẽ tạo (bỏ dòng thiếu tên; bỏ dòng trùng nếu chọn "Bỏ qua"). Không trạng thái, không điểm AI. */
export function planImport(rows: ClassifiedRow[], ctx: ImportContext): PlannedImport[] {
  return rows
    .filter((r) => r.kind === "ok" || (r.kind === "duplicate" && ctx.policy === "create"))
    .map((r) => {
      const v = r.values;
      const jobId = (ctx.jobFromColumn && v.jobTitle && matchJob(v.jobTitle, ctx.jobs)) || ctx.jobId;
      return {
        line: r.line,
        cvText: v.cvText ?? "",
        draft: {
          fullName: cell(v.fullName),
          phone: v.phone ?? "",
          email: v.email ?? "",
          jobId,
          source: cell(v.source) || ctx.source,
          owner: ctx.owner,
          receivedDate: parseDateCell(v.appliedDate) || ctx.today,
          cvLink: v.cvLink ?? "",
          yearsExp: v.yearsExp ?? "",
          expectedSalary: v.expectedSalary ?? "",
          note: v.note ?? "",
          ...(v.consentStatus?.trim()
            ? { consentStatus: parseConsent(v.consentStatus), consentDate: parseConsent(v.consentStatus) === "Chưa xác nhận" ? "" : ctx.today, consentNote: "Theo file nhập" }
            : {}),
        },
      };
    });
}
