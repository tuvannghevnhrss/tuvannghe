"use client";

/** Tab "Nhập từ Excel": nhập ứng viên từ file .xlsx / .csv của trang tuyển dụng. */
import { useState } from "react";
import { formatDate, toIsoDate, toTimestamp } from "@/lib/recruiter/dates";
import {
  applySavedMapping,
  classifyRows,
  extractRows,
  findHeaderRow,
  headerNames,
  IMPORT_FIELDS,
  IMPORT_MAX_ROWS,
  MAX_IMPORT_BYTES,
  parseCsv,
  parseDateCell,
  planImport,
  readSheetRows,
  type DuplicatePolicy,
  type ImportField,
  type Mapping,
  type Table,
} from "@/lib/recruiter/importSheet";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Candidate, Dataset } from "@/lib/recruiter/types";
import { useCvQueue } from "./cvQueue";
import { Button, Card, Field, inputClass, useToast } from "./ui";

const KIND_LABEL = { ok: "Hợp lệ", missingName: "Thiếu tên", duplicate: "Trùng" } as const;
const KIND_CLASS = { ok: "bg-emerald-100 text-emerald-800", missingName: "bg-red-100 text-red-800", duplicate: "bg-amber-100 text-amber-900" } as const;

type Result = { created: Candidate[]; withText: { candidate: Candidate; text: string }[]; linkOnly: number };

export default function ImportSheet({ data }: { data: Dataset }) {
  const store = useRecruiterStore();
  const queue = useCvQueue();
  const toast = useToast();
  const [fileName, setFileName] = useState("");
  const [table, setTable] = useState<Table>([]);
  const [headerRow, setHeaderRow] = useState(-1);
  const [mapping, setMapping] = useState<Mapping>({});
  const [jobId, setJobId] = useState("");
  const [source, setSource] = useState("");
  const [policy, setPolicy] = useState<DuplicatePolicy>("skip");
  const [jobFromColumn, setJobFromColumn] = useState(true);
  const [saveMapping, setSaveMapping] = useState(true);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const openJobs = data.jobs.filter((j) => j.status !== "Đã đóng");
  const selectedSource = source || data.settings.sources[0] || "";
  const owner = data.settings.currentUserName;
  const today = toIsoDate(new Date());
  const headers = headerNames(table[headerRow]);

  const { rows, skipped } = headerRow >= 0 ? extractRows(table, headerRow, mapping) : { rows: [], skipped: 0 };
  const classified = classifyRows(rows, data.candidates);
  const count = (kind: keyof typeof KIND_LABEL) => classified.filter((r) => r.kind === kind).length;
  const planned = planImport(classified, { jobId, jobs: data.jobs, source: selectedSource, owner, today, policy, jobFromColumn });

  function load(next: Table, name: string, nextSource = selectedSource) {
    const row = findHeaderRow(next);
    setTable(next);
    setFileName(name);
    setHeaderRow(row);
    setResult(null);
    setError(row < 0 ? "Không tìm thấy dòng tiêu đề (cần dòng có ít nhất 3 ô chữ trong 10 dòng đầu)." : "");
    if (row >= 0) setMapping(applySavedMapping(headerNames(next[row]), data.settings.importMappings[nextSource]));
  }

  async function choose(file: File | undefined) {
    if (!file) return;
    setError("");
    if (file.size > MAX_IMPORT_BYTES) return setError("File lớn hơn 10 MB.");
    setWorking(true);
    try {
      const isCsv = /\.(csv|txt)$/i.test(file.name);
      load(isCsv ? parseCsv(await file.text()) : await readSheetRows(await file.arrayBuffer()), file.name);
    } catch {
      setError("Không đọc được file. Hãy chọn file .xlsx hoặc .csv.");
    } finally {
      setWorking(false);
    }
  }

  function changeSource(next: string) {
    setSource(next);
    // nguồn này đã có bộ ghép cột lưu từ lần trước thì áp dụng ngay
    if (headerRow >= 0 && data.settings.importMappings[next]) setMapping(applySavedMapping(headers, data.settings.importMappings[next]));
  }

  const setField = (key: ImportField, name: string) => setMapping((m) => ({ ...m, [key]: name || undefined }));

  async function run() {
    if (!planned.length || working) return;
    setWorking(true);
    try {
      const created = await store.createCandidates(planned.map((p) => p.draft), `Nhập từ file ${fileName}`);
      if (saveMapping && selectedSource) {
        const clean = Object.fromEntries(Object.entries(mapping).filter(([, v]) => v)) as Record<string, string>;
        await store.saveSettings({ importMappings: { ...data.settings.importMappings, [selectedSource]: clean } });
      }
      const withText = created.map((candidate, i) => ({ candidate, text: planned[i].cvText })).filter((x) => x.text.trim());
      if (data.settings.saveCvText) {
        for (const { candidate, text } of withText) {
          await store.cvTexts.put({ personKey: candidate.personKey, text, fileName: "CV từ file nhập", savedAt: toTimestamp(new Date()) }).catch(() => {});
        }
      }
      const linkOnly = created.filter((c, i) => c.cvLink.trim() && !planned[i].cvText.trim()).length;
      setResult({ created, withText, linkOnly });
      setTable([]);
      setHeaderRow(-1);
      toast(`Đã nhập ${created.length} hồ sơ`);
    } catch {
      setError("Không nhập được. Dữ liệu hiện tại không bị thay đổi.");
    } finally {
      setWorking(false);
    }
  }

  function enqueue() {
    if (!result) return;
    for (const { candidate, text } of result.withText) {
      queue.addStored(
        { jobId: candidate.jobId, source: candidate.source, owner: candidate.owner, receivedDate: candidate.receivedDate },
        { fileName: "CV từ file nhập", text, personKey: candidate.personKey, candidateId: candidate.id },
      );
    }
    toast(`Đã đưa ${result.withText.length} hồ sơ vào hàng chờ`);
    setResult({ ...result, withText: [] });
  }

  return (
    <Card title="Nhập ứng viên từ file Excel / CSV">
      <p className="mb-3 text-sm text-slate-600">
        Dùng file xuất từ TopCV, VietnamWorks… Hồ sơ nhập vào ở trạng thái “Mới”, chưa có điểm AI. Tối đa {IMPORT_MAX_ROWS.toLocaleString("vi-VN")} dòng mỗi lần.
      </p>
      <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium focus-within:ring-2 focus-within:ring-blue-300 hover:border-blue-600 hover:text-blue-700">
        Chọn file .xlsx / .csv
        <input type="file" accept=".xlsx,.csv,.txt" className="sr-only" disabled={working}
          onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {fileName && <span className="ml-3 break-all text-sm text-slate-700">{fileName}</span>}
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {result && (
        <div className="mt-3 space-y-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          <p><b>Đã nhập {result.created.length} hồ sơ.</b></p>
          {!!result.withText.length && (
            <Button size="sm" onClick={enqueue}>Đưa {result.withText.length} hồ sơ có nội dung CV vào hàng chờ chấm AI</Button>
          )}
          {result.linkOnly > 0 && (
            <p className="text-xs">{result.linkOnly} hồ sơ chỉ có link CV: hãy tải file CV về rồi kéo thả vào tab “Tải CV” để chấm AI.</p>
          )}
        </div>
      )}

      {headerRow >= 0 && (
        <div className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="Vị trí (JD) cho cả file *">
              <select className={inputClass} value={jobId} onChange={(e) => setJobId(e.target.value)}>
                <option value="">— Chọn vị trí —</option>
                {openJobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
              </select>
            </Field>
            <Field label="Nguồn cho cả file">
              <select className={inputClass} value={selectedSource} onChange={(e) => changeSource(e.target.value)}>
                {data.settings.sources.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Dòng tiêu đề (số dòng trong file)">
              <input type="number" min={1} max={table.length} className={inputClass} value={headerRow + 1}
                onChange={(e) => {
                  const row = Math.max(0, Math.min(table.length - 1, Number(e.target.value) - 1 || 0));
                  setHeaderRow(row);
                  setMapping(applySavedMapping(headerNames(table[row]), data.settings.importMappings[selectedSource]));
                }} />
            </Field>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-900">Ghép cột</h3>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {IMPORT_FIELDS.map((f) => (
                <Field key={f.key} label={f.label}>
                  <select className={inputClass} value={mapping[f.key] ?? ""} onChange={(e) => setField(f.key, e.target.value)}>
                    <option value="">— không dùng —</option>
                    {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                  </select>
                </Field>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-700">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={jobFromColumn} disabled={!mapping.jobTitle} onChange={(e) => setJobFromColumn(e.target.checked)} />
                Theo cột “Vị trí ứng tuyển” khi khớp tên vị trí đã có
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={saveMapping} onChange={(e) => setSaveMapping(e.target.checked)} />
                Nhớ cách ghép cột cho nguồn “{selectedSource}”
              </label>
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-900">Xem trước</h3>
            <p className="mb-2 text-sm text-slate-700">
              {classified.length} dòng: <b>{count("ok")}</b> hợp lệ · <b>{count("missingName")}</b> thiếu tên · <b>{count("duplicate")}</b> trùng
              {skipped > 0 && <span className="text-amber-800"> · bỏ {skipped} dòng vượt giới hạn {IMPORT_MAX_ROWS.toLocaleString("vi-VN")}</span>}
            </p>
            {!mapping.fullName && <p role="alert" className="mb-2 text-sm text-red-700">Hãy chọn cột “Họ tên”.</p>}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="p-2">Dòng</th><th className="p-2">Kết quả</th><th className="p-2">Họ tên</th><th className="p-2">SĐT</th>
                    <th className="p-2">Email</th><th className="p-2">Vị trí</th><th className="p-2">Ngày</th>
                  </tr>
                </thead>
                <tbody>
                  {classified.slice(0, 20).map((r) => (
                    <tr key={r.line} className="border-b border-slate-100">
                      <td className="p-2">{r.line}</td>
                      <td className="p-2">
                        <span className={`rounded-full px-2 py-0.5 ${KIND_CLASS[r.kind]}`}>
                          {KIND_LABEL[r.kind]}{r.duplicateOf ? ` (${r.duplicateOf === "existing" ? "đã có" : "trong file"})` : ""}
                        </span>
                      </td>
                      <td className="p-2">{r.values.fullName}</td>
                      <td className="p-2">{r.values.phone}</td>
                      <td className="p-2">{r.values.email}</td>
                      <td className="p-2">{r.values.jobTitle}</td>
                      <td className="p-2">{r.values.appliedDate ? formatDate(parseDateCell(r.values.appliedDate)) || r.values.appliedDate : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {classified.length > 20 && <p className="mt-1 text-xs text-slate-500">Hiện 20 dòng đầu trong {classified.length} dòng.</p>}
          </div>

          <fieldset className="text-sm text-slate-700">
            <legend className="mb-1 font-semibold text-slate-900">Dòng trùng (cùng SĐT hoặc email)</legend>
            <label className="mr-5 inline-flex items-center gap-2">
              <input type="radio" name="dup" checked={policy === "skip"} onChange={() => setPolicy("skip")} /> Bỏ qua
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="radio" name="dup" checked={policy === "create"} onChange={() => setPolicy("create")} /> Vẫn tạo hồ sơ ứng tuyển mới (cùng người)
            </label>
          </fieldset>

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" disabled={working || !jobId || !mapping.fullName || !planned.length} onClick={run}>
              Nhập {planned.length} hồ sơ
            </Button>
            {!jobId && <span className="text-xs text-slate-500">Chọn vị trí cho cả file để nhập.</span>}
          </div>
        </div>
      )}
    </Card>
  );
}
