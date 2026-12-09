import { describe, expect, it } from "vitest";
import { backupStatus } from "../../src/lib/recruiter/backup";
import {
  countUnbackedUp,
  formatBytes,
  isSafari,
  safariBannerHidden,
  safariBannerHideUntil,
  shouldShowWelcome,
  welcomeKind,
  withStaffMember,
} from "../../src/lib/recruiter/onboarding";
import type { StoreMeta } from "../../src/lib/recruiter/store/RecruiterStore";
import { candidate, dataset, moved } from "./fixtures";

const meta = (patch: Partial<StoreMeta> = {}): StoreMeta => ({
  createdAt: "2026-11-01 08:00:00",
  lastBackupAt: "",
  lastChangeAt: "",
  settingsDirty: false,
  pristine: false,
  ...patch,
});
const settings = (currentUserName: string) => ({ ...dataset().settings, currentUserName });

describe("màn hình chào", () => {
  it("hiện khi lần đầu dùng hoặc chưa biết 'Tôi là'", () => {
    expect(shouldShowWelcome(meta({ pristine: true }), settings("Lan"))).toBe(true);
    expect(shouldShowWelcome(meta(), settings(""))).toBe(true);
    expect(shouldShowWelcome(meta(), settings("   "))).toBe(true);
  });

  it("không hiện khi đã có dữ liệu và đã biết tên", () => {
    expect(shouldShowWelcome(meta(), settings("Lan"))).toBe(false);
  });
});

describe("loại màn hình chào", () => {
  it("lần đầu dùng: đủ 3 bước; đã có dữ liệu nhưng chưa biết tên: chỉ hỏi tên", () => {
    expect(welcomeKind(meta({ pristine: true }), settings(""))).toBe("full");
    expect(welcomeKind(meta({ pristine: true }), settings("Lan"))).toBe("full");
    expect(welcomeKind(meta(), settings(" "))).toBe("name");
    expect(welcomeKind(meta(), settings("Lan"))).toBeNull();
  });
});

describe("thêm tên vào danh sách nhân viên", () => {
  it("thêm tên mới, bỏ khoảng trắng thừa", () => {
    expect(withStaffMember(["Lan"], "  Hoa ")).toEqual(["Lan", "Hoa"]);
    expect(withStaffMember([], "Hoa")).toEqual(["Hoa"]);
  });

  it("tên đã có (không phân biệt hoa thường) hoặc rỗng thì giữ nguyên mảng cũ", () => {
    const staff = ["Lan", "Minh"];
    expect(withStaffMember(staff, "lan")).toBe(staff);
    expect(withStaffMember(staff, "  ")).toBe(staff);
  });
});

describe("nhận diện Safari", () => {
  const SAFARI_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
  const CHROME_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
  const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
  const IPHONE_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.0.0 Mobile/15E148 Safari/604.1";

  it.each([
    ["Safari trên Mac", SAFARI_MAC, 0, true],
    ["Safari trên iPhone", IPHONE_SAFARI, 5, true],
    ["Chrome trên iPhone (cùng lõi WebKit)", IPHONE_CHROME, 5, true],
    ["iPad bật 'trang web máy tính'", SAFARI_MAC, 5, true],
    ["Chrome trên Mac", CHROME_MAC, 0, false],
    ["Edge", `${CHROME_MAC} Edg/126.0.0.0`, 0, false],
    ["Chrome trên Android", "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36", 5, false],
    ["Firefox", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0", 0, false],
  ])("%s", (_, userAgent, touch, expected) => {
    expect(isSafari(userAgent, touch)).toBe(expected);
  });

  it("banner ẩn 30 ngày rồi hiện lại", () => {
    const now = Date.UTC(2026, 11, 9);
    const until = safariBannerHideUntil(now);
    expect(safariBannerHidden(null, now)).toBe(false);
    expect(safariBannerHidden("không phải số", now)).toBe(false);
    expect(safariBannerHidden(until, now + 29 * 86_400_000)).toBe(true);
    expect(safariBannerHidden(until, now + 31 * 86_400_000)).toBe(false);
  });
});

describe("nhắc sao lưu", () => {
  const stamp = (day: number) => `2026-12-${String(day).padStart(2, "0")} 09:00:00`;
  const many = (n: number, updatedAt: string) => Array.from({ length: n }, (_, i) => candidate(`c${i}`, { updatedAt }));

  it("đếm hồ sơ mới hoặc sửa kể từ lần sao lưu cuối, kể cả chỉ thêm ghi chú", () => {
    const data = dataset({
      candidates: [candidate("cu", { updatedAt: stamp(1) }), candidate("sua", { updatedAt: stamp(6) }), candidate("ghichu", { updatedAt: stamp(1) }), candidate("an", { updatedAt: stamp(7), hidden: true })],
      activities: [moved("ghichu", "Đã PV", "2026-12-07"), moved("khong-co", "Đã PV", "2026-12-07")],
    });
    expect(countUnbackedUp(data, meta({ lastBackupAt: stamp(5) }))).toBe(2);
    expect(countUnbackedUp(data, meta({ lastBackupAt: "" }))).toBe(3); // chưa từng sao lưu: mọi hồ sơ đang hiện
  });

  it("nhắc khi quá 20 hồ sơ mới/sửa, dù mới sao lưu hôm qua", () => {
    const m = meta({ lastBackupAt: stamp(8), lastChangeAt: stamp(9) });
    expect(backupStatus(m, "2026-12-09", 20)).toMatchObject({ overdue: false, reason: null });
    expect(backupStatus(m, "2026-12-09", 21)).toMatchObject({ overdue: true, reason: "count", changed: 21 });
  });

  it("vẫn nhắc theo số ngày; không nhắc khi đã sao lưu hoặc chưa có dữ liệu", () => {
    const old = meta({ lastBackupAt: stamp(1), lastChangeAt: stamp(2) });
    expect(backupStatus(old, "2026-12-09", 3)).toMatchObject({ overdue: true, reason: "days" });
    expect(backupStatus(old, "2026-12-09", 99)).toMatchObject({ reason: "count" });
    expect(backupStatus(meta({ lastBackupAt: stamp(9), lastChangeAt: stamp(8) }), "2026-12-30", 99)).toMatchObject({ upToDate: true, overdue: false });
    expect(backupStatus(meta({ pristine: true }), "2026-12-30", 99).overdue).toBe(false);
  });

  it("đếm đủ nhiều hồ sơ", () => {
    expect(countUnbackedUp(dataset({ candidates: many(25, stamp(8)) }), meta({ lastBackupAt: stamp(5) }))).toBe(25);
  });
});

describe("dung lượng", () => {
  it.each([
    [0, "0 B"],
    [1023, "1023 B"],
    [1536, "1,5 KB"],
    [5 * 1024 * 1024, "5 MB"],
    [3.25 * 1024 ** 3, "3,3 GB"],
  ])("%d byte → %s", (bytes, text) => expect(formatBytes(bytes)).toBe(text));

  it("giá trị lạ cho dấu gạch", () => {
    expect(formatBytes(NaN)).toBe("—");
    expect(formatBytes(-1)).toBe("—");
  });
});
