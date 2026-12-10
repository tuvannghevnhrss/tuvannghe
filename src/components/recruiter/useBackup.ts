"use client";

import { useState } from "react";
import { backupFileName } from "@/lib/recruiter/backup";
import { toIsoDate } from "@/lib/recruiter/dates";
import { datasetToXlsx } from "@/lib/recruiter/excel";
import { useRecruiterStore } from "@/lib/recruiter/store/useRecruiter";
import { useToast } from "./ui";

export function downloadFile(content: BlobPart, fileName: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // chờ trình duyệt bắt đầu tải rồi mới thu hồi
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Tải bản sao lưu Excel của toàn bộ dữ liệu. */
export function useBackup(options: { withCvText?: boolean } = {}) {
  const store = useRecruiterStore();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function backup() {
    setBusy(true);
    try {
      const buffer = await datasetToXlsx(await store.exportAll(), { cvTexts: options.withCvText ? await store.cvTexts.list() : undefined });
      downloadFile(buffer, backupFileName(toIsoDate(new Date())), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      await store.markBackedUp();
      toast("Đã tải file sao lưu về máy");
    } catch {
      toast("Không tạo được file sao lưu. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return { backup, busy };
}
