// @vitest-environment jsdom
/** Lỗi nhỏ vòng 3.1: dữ liệu mẫu không tính vào nhắc sao lưu; nhãn "Tôi là" không xuống dòng và gọn trên điện thoại. */
import "fake-indexeddb/auto";
import { cleanup, render, screen } from "@testing-library/react";
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { WhoAmI } from "../../src/components/recruiter/CurrentUser";
import { BACKUP_REMINDER_RECORDS, backupStatus } from "../../src/lib/recruiter/backup";
import { countUnbackedUp } from "../../src/lib/recruiter/onboarding";
import { SAMPLE_PREFIX, withSample, withoutSample } from "../../src/lib/recruiter/sampleData";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import type { RecruiterStore, StoreMeta } from "../../src/lib/recruiter/store/RecruiterStore";
import { RecruiterStoreProvider } from "../../src/lib/recruiter/store/useRecruiter";
import { candidate, dataset, moved } from "./fixtures";

afterEach(cleanup);

const meta = (patch: Partial<StoreMeta> = {}): StoreMeta => ({ createdAt: "2026-12-01 08:00:00", lastBackupAt: "2026-12-05 08:00:00", lastChangeAt: "2026-12-09 08:00:00", settingsDirty: false, pristine: false, ...patch });

describe("nhắc sao lưu và dữ liệu mẫu", () => {
  it("hồ sơ dữ liệu mẫu (mã demo-) không tính vào số hồ sơ chưa sao lưu", () => {
    const sample = Array.from({ length: 80 }, (_, i) => candidate(`${SAMPLE_PREFIX}${i}`, { updatedAt: "2026-12-09 08:00:00" }));
    const data = dataset({
      candidates: [...sample, candidate("that-1", { updatedAt: "2026-12-09 08:00:00" }), candidate("that-2", { updatedAt: "2026-12-01 08:00:00" })],
      activities: [moved(`${SAMPLE_PREFIX}1`, "Đã PV", "2026-12-08"), moved("that-2", "Đã PV", "2026-12-08")],
    });
    // chỉ that-1 (sửa sau lần sao lưu) và that-2 (có nhật ký mới) được tính
    expect(countUnbackedUp(data, meta())).toBe(2);
    // chưa từng sao lưu: chỉ tính hồ sơ thật
    expect(countUnbackedUp(data, meta({ lastBackupAt: "" }))).toBe(2);
  });

  it("nạp rồi gỡ dữ liệu mẫu không làm hiện nhắc 'quá nhiều hồ sơ chưa sao lưu'", () => {
    const real = dataset({ candidates: [candidate("that", { updatedAt: "2026-12-01 08:00:00" })] });
    const loaded = withSample(real, "2026-12-09");
    expect(loaded.candidates.length).toBeGreaterThan(BACKUP_REMINDER_RECORDS);
    expect(backupStatus(meta(), "2026-12-09", countUnbackedUp(loaded, meta())).reason).not.toBe("count");
    expect(countUnbackedUp(withoutSample(loaded), meta())).toBe(0);
  });

  it("hồ sơ thật vượt ngưỡng vẫn được nhắc", () => {
    const many = dataset({ candidates: Array.from({ length: BACKUP_REMINDER_RECORDS + 1 }, (_, i) => candidate(`that-${i}`, { updatedAt: "2026-12-09 08:00:00" })) });
    expect(backupStatus(meta(), "2026-12-09", countUnbackedUp(many, meta())).reason).toBe("count");
  });
});

describe('nhãn "Tôi là"', () => {
  it("không xuống dòng; trên điện thoại chỉ hiện biểu tượng người, nhãn vẫn có cho trình đọc màn hình", async () => {
    const { container } = render(<StoreHost><WhoAmI settings={{ ...dataset().settings, currentUserName: "Nguyễn Văn An", staff: ["Nguyễn Văn An"] }} /></StoreHost>);
    const input = (await screen.findByLabelText("Tôi là")) as HTMLInputElement; // ô nhập vẫn có nhãn
    expect(input.className).toContain("sm:w-44");
    const label = container.querySelector("label")!;
    expect(label.className).toContain("whitespace-nowrap");
    expect(container.querySelector("svg")!.getAttribute("class")).toContain("sm:hidden");
    expect(container.querySelector("svg")!.getAttribute("aria-hidden")).toBe("true");
    const text = screen.getByText("Tôi là");
    expect(text.className).toContain("sr-only");
    expect(text.className).toContain("sm:not-sr-only");
  });
});

/** WhoAmI cần store (useSetCurrentUser); dựng một store thật để có ngữ cảnh. */
function StoreHost({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<RecruiterStore | null>(null);
  useEffect(() => {
    void createLocalStore({ userId: crypto.randomUUID() }).then(setStore);
  }, []);
  return store ? <RecruiterStoreProvider store={store}>{children}</RecruiterStoreProvider> : <p>…</p>;
}
