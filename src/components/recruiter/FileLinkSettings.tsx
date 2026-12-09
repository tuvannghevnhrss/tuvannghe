"use client";

import { useFileLink } from "./FileLinkContext";
import { Button } from "./ui";

/** Chỉ hiện trên trình duyệt hỗ trợ (Chrome/Edge). */
export default function FileLinkSettings() {
  const { supported, status, fileName, error, link, reconnect, unlink } = useFileLink();
  if (!supported) return null;

  return (
    <div className="space-y-2 border-t border-slate-200 pt-3">
      <h3 className="font-semibold text-slate-900">Liên kết file Excel (tự lưu)</h3>
      <p>
        Chọn một file .xlsx (ví dụ trong thư mục OneDrive). Sau mỗi thay đổi, dữ liệu được gộp với nội dung trong file rồi ghi lại.
        Không mở file đó bằng Excel trong lúc đang dùng.
      </p>
      {status === "off" ? (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => link("open")}>Chọn file có sẵn</Button>
          <Button onClick={() => link("create")}>Tạo file mới</Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="break-all">
            File: <b>{fileName}</b> —{" "}
            {{ "needs-permission": "cần cấp quyền lại", syncing: "đang lưu…", ok: "đã lưu", error: "chưa lưu được" }[status]}
          </span>
          {status !== "ok" && status !== "syncing" && <Button size="sm" variant="primary" onClick={reconnect}>Lưu lại vào file</Button>}
          <Button size="sm" onClick={unlink}>Gỡ liên kết</Button>
        </div>
      )}
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-red-700">{error}</p>}
    </div>
  );
}
