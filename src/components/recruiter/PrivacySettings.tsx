"use client";

/**
 * Dữ liệu cá nhân: người quá thời hạn lưu (hoặc đã từ chối cho xử lý dữ liệu) → gia hạn hoặc ẩn danh hóa.
 * Ẩn danh hóa không hoàn tác được nên phải gõ chữ xác nhận.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { RETENTION_OPTIONS } from "@/lib/recruiter/constants";
import { formatDate, toIsoDate } from "@/lib/recruiter/dates";
import { overduePersons, type AnonReason, type PersonRetention } from "@/lib/recruiter/privacy";
import { useRecruiterData, useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import { Button, Card, Field, inputClass, useToast } from "./ui";

export const ANON_CONFIRM_WORD = "ẨN DANH";

/** Danh sách người quá hạn lưu; đọc cả hồ sơ đã ẩn khỏi danh sách vì dữ liệu cá nhân của họ vẫn còn trong máy. */
export function useOverdue() {
  const store = useRecruiterStore();
  const { data } = useRecruiterData();
  const [list, setList] = useState<PersonRetention[]>([]);
  const months = data?.settings.retentionMonths ?? 12;
  useEffect(() => {
    let alive = true;
    store
      .exportAll()
      .then((all) => alive && setList(overduePersons(all, months, toIsoDate(new Date()))))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [store, data, months]);
  return list;
}

/** Hộp xác nhận hai bước: bấm nút rồi gõ đúng chữ mới thực hiện. */
export function AnonymizeConfirm({ onConfirm, onCancel, busy }: { onConfirm: () => void; onCancel: () => void; busy?: boolean }) {
  const [text, setText] = useState("");
  return (
    <div role="group" aria-label="Xác nhận ẩn danh hóa" className="mt-2 space-y-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
      <p>
        <b>Không thể hoàn tác.</b> Họ tên, SĐT, email, link CV, ghi chú, nội dung CV đã lưu và nội dung lịch sử của người này sẽ bị xóa khỏi máy này.
        Vị trí, nguồn, trạng thái, ngày và điểm được giữ để báo cáo không đổi.
      </p>
      <Field label={`Gõ ${ANON_CONFIRM_WORD} để xác nhận`}>
        <input className={inputClass} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
      </Field>
      <div className="flex gap-2">
        <Button variant="danger" disabled={busy || text.trim().toUpperCase() !== ANON_CONFIRM_WORD} onClick={onConfirm}>Ẩn danh hóa vĩnh viễn</Button>
        <Button onClick={onCancel}>Hủy</Button>
      </div>
    </div>
  );
}

export default function PrivacySettings() {
  const store = useRecruiterStore();
  const toast = useToast();
  const { data } = useRecruiterData();
  const overdue = useOverdue();
  const [acting, setActing] = useState<{ key: string; mode: "extend" | "anon" } | null>(null);
  const [months, setMonths] = useState("6");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  if (!data) return null;

  async function anonymize(p: PersonRetention) {
    const why: AnonReason = p.refused ? "refused" : "expired";
    setBusy(true);
    try {
      const n = await store.anonymizePerson(p.key, why);
      setDone((d) => d + n);
      setActing(null);
      toast(`Đã ẩn danh hóa ${n} hồ sơ`);
    } catch {
      toast("Không ẩn danh hóa được. Dữ liệu không bị thay đổi.");
    } finally {
      setBusy(false);
    }
  }

  async function extend(p: PersonRetention) {
    setBusy(true);
    try {
      const until = await store.extendRetention(p.key, Number(months), reason);
      setActing(null);
      setReason("");
      toast(`Đã gia hạn lưu hồ sơ đến ${formatDate(until)}`);
    } catch {
      toast("Không gia hạn được. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Dữ liệu cá nhân">
      <div id="du-lieu-ca-nhan" className="space-y-3 text-sm text-slate-700">
        <p>
          Hồ sơ được giữ trong {data.settings.retentionMonths} tháng kể từ lần hoạt động cuối của người đó (đổi ở “Thông tin chung”). Quá hạn, hoặc khi ứng viên không đồng ý,
          hãy <b>gia hạn</b> (nếu có lý do) hoặc <b>ẩn danh hóa</b>. Khi ứng viên yêu cầu xóa dữ liệu, dùng nút “Xóa dữ liệu theo yêu cầu của ứng viên” trong hồ sơ của họ.
        </p>

        {done > 0 && (
          <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
            Đã ẩn danh hóa {done} hồ sơ. <b>Hãy tải bản sao lưu mới ngay</b> (Dữ liệu: sao lưu &amp; khôi phục). Các bản sao lưu Excel bạn đã tải trước đó vẫn còn dữ liệu cũ:
            bạn cần tự xóa chúng, kể cả file đã chia sẻ cho người khác.
          </p>
        )}

        {!overdue.length ? (
          <p className="text-slate-500">Chưa có ai quá thời hạn lưu hoặc từ chối cho xử lý dữ liệu.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {overdue.map((p) => (
              <li key={p.key} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <b className="min-w-0 flex-1 text-slate-900">{p.name || "(không tên)"}</b>
                  <span className="text-xs text-slate-500">
                    {p.refused ? "Ứng viên không đồng ý xử lý dữ liệu" : `Hết hạn lưu ${formatDate(p.expiresOn)}`} · {p.candidates.length} hồ sơ · hoạt động cuối {formatDate(p.lastActivity)}
                    {p.hiddenOnly && " · đã ẩn khỏi danh sách"}
                  </span>
                  <Button size="sm" onClick={() => setActing({ key: p.key, mode: "extend" })}>Gia hạn</Button>
                  <Button size="sm" variant="danger" onClick={() => setActing({ key: p.key, mode: "anon" })}>Ẩn danh hóa</Button>
                </div>
                {acting?.key === p.key && acting.mode === "extend" && (
                  <div className="mt-2 grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[8rem_minmax(0,1fr)_auto]">
                    <Field label="Gia hạn thêm">
                      <select className={inputClass} value={months} onChange={(e) => setMonths(e.target.value)}>
                        {RETENTION_OPTIONS.map((m) => <option key={m} value={m}>{m} tháng</option>)}
                      </select>
                    </Field>
                    <Field label="Lý do (ghi vào lịch sử)">
                      <input className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="vd: đang cân nhắc cho vị trí mới" />
                    </Field>
                    <div className="flex items-end gap-2">
                      <Button variant="primary" disabled={busy || !reason.trim()} onClick={() => extend(p)}>Gia hạn</Button>
                      <Button onClick={() => setActing(null)}>Hủy</Button>
                    </div>
                  </div>
                )}
                {acting?.key === p.key && acting.mode === "anon" && <AnonymizeConfirm busy={busy} onConfirm={() => anonymize(p)} onCancel={() => setActing(null)} />}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-slate-500">
          Ghi chú: ẩn danh hóa chỉ xóa dữ liệu trong trình duyệt này. File Excel đã sao lưu, file liên kết và bản sao ở máy khác cần được xử lý riêng.{" "}
          <Link className="underline" href="/nhatuyendung/app/huong-dan">Xem hướng dẫn</Link>
        </p>
      </div>
    </Card>
  );
}
