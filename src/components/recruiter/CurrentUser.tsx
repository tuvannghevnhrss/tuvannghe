"use client";

/** "Tôi là": ô chọn trên thanh trên và hộp hỏi tên khi chưa biết bạn là ai. */
import { UserIcon } from "@heroicons/react/24/outline";
import { useState } from "react";
import { withStaffMember } from "@/lib/recruiter/onboarding";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import type { Settings } from "@/lib/recruiter/types";
import Modal from "./Modal";
import { Button, Field, inputClass } from "./ui";

/** Đặt "Tôi là"; tên mới tự được thêm vào danh sách nhân viên (dùng cho ô "Phụ trách"). */
export function useSetCurrentUser() {
  const store = useRecruiterStore();
  return async (name: string) => {
    const me = name.trim();
    if (!me) return;
    const { staff } = await store.getSettings();
    const next = withStaffMember(staff, me);
    // chỉ đổi tên thì không coi là sửa dữ liệu dùng chung; thêm nhân viên mới thì có
    await store.saveSettings(next === staff ? { currentUserName: me } : { staff: next, currentUserName: me });
  };
}

export function WhoAmI({ settings }: { settings: Settings }) {
  const setUser = useSetCurrentUser();
  const [draft, setDraft] = useState<string | null>(null);
  const known = (name: string) => settings.staff.includes(name);

  async function commit(text = draft) {
    if (text === null) return;
    setDraft(null);
    const name = text.trim();
    // để trống hoặc không đổi thì giữ tên cũ
    if (name && name !== settings.currentUserName) await setUser(name);
  }

  return (
    <label className="flex items-center gap-2 whitespace-nowrap text-xs text-slate-600">
      {/* điện thoại: chỉ hiện biểu tượng người + tên; nhãn "Tôi là" vẫn có cho trình đọc màn hình */}
      <UserIcon aria-hidden className="h-4 w-4 shrink-0 sm:hidden" />
      <span className="sr-only sm:not-sr-only">Tôi là</span>
      <input
        list="whoami-staff"
        autoComplete="off"
        className={`${inputClass} w-32 py-1 sm:w-44`}
        value={draft ?? settings.currentUserName}
        onChange={(e) => {
          setDraft(e.target.value);
          // chọn một tên có sẵn trong danh sách thì áp dụng ngay
          if (known(e.target.value)) void commit(e.target.value);
        }}
        onBlur={() => commit()}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      <datalist id="whoami-staff">
        {settings.staff.map((name) => <option key={name} value={name} />)}
      </datalist>
    </label>
  );
}

/** Hỏi tên một lần khi dữ liệu đã có nhưng chưa biết "Tôi là", để nhật ký không ghi người thực hiện trống. */
export function NamePrompt({ onDone }: { onDone: () => void }) {
  const setUser = useSetCurrentUser();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  return (
    // không đóng được: nhật ký cần biết ai là người thao tác
    <Modal label="Bạn là ai?" onClose={() => {}}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setSaving(true);
          await setUser(name);
          onDone();
        }}
      >
        <h2 className="text-lg font-semibold text-slate-900">Bạn là ai?</h2>
        <p className="text-sm text-slate-600">Tên này được ghi vào lịch sử mỗi lần bạn đổi trạng thái hay gửi tin cho ứng viên. Đổi lại được ở thanh trên.</p>
        <Field label="Tôi là">
          <input autoFocus className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="vd: Nguyễn Văn An" />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={!name.trim() || saving}>Tiếp tục</Button>
        </div>
      </form>
    </Modal>
  );
}
