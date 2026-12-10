// @vitest-environment jsdom
/** Phỏng vấn nhiều vòng: tiêu chí, đồng bộ trường cũ, di chuyển dữ liệu, .ics, trùng giờ, báo cáo, giao diện. */
import "fake-indexeddb/auto";
import { openDB } from "idb";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CandidatesPage from "../../src/app/nhatuyendung/app/ung-vien/page";
import InterviewCalendarPage from "../../src/app/nhatuyendung/app/lich-pv/page";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";
import { datasetToXlsx, xlsxToDataset } from "../../src/lib/recruiter/excel";
import { buildIcs, escapeText, foldLine, googleCalendarUrl, localRange } from "../../src/lib/recruiter/ics";
import { interviewSheetHtml } from "../../src/lib/recruiter/interviewSheet";
import {
  averageScore,
  criteriaFor,
  fillInterviews,
  findConflicts,
  legacyFields,
  requiredCriteria,
  weekDays,
  weekStart,
} from "../../src/lib/recruiter/interviews";
import { computeReport } from "../../src/lib/recruiter/report";
import { interviewSchema } from "../../src/lib/recruiter/schema";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";
import type { Interview } from "../../src/lib/recruiter/types";
import { candidate, dataset, job } from "./fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app/ung-vien",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

const iv = (id: string, patch: Partial<Interview> = {}): Interview =>
  interviewSchema.parse({ id, candidateId: "c1", round: 1, date: "2026-12-14", time: "09:30", interviewers: ["Lan"], ...patch });

const unfold = (ics: string) => ics.replace(/\r\n /g, "");

describe("tiêu chí chấm", () => {
  const requirements = "BẮT BUỘC:\n- Tốt nghiệp Cao đẳng trở lên\n- Tối thiểu 1 năm kinh nghiệm B2B\nƯU TIÊN:\n- Ngành phần mềm";

  it("lấy yêu cầu bắt buộc, bỏ mục ưu tiên; thêm 3 tiêu chí chung", () => {
    expect(requiredCriteria(requirements)).toEqual(["Tốt nghiệp Cao đẳng trở lên", "Tối thiểu 1 năm kinh nghiệm B2B"]);
    expect(criteriaFor({ requirements, interviewCriteria: [] })).toEqual([
      "Tốt nghiệp Cao đẳng trở lên", "Tối thiểu 1 năm kinh nghiệm B2B", "Giao tiếp", "Thái độ", "Phù hợp văn hóa",
    ]);
  });
  it("danh sách đã sửa theo vị trí thì dùng đúng danh sách đó; không có mục bắt buộc thì chỉ 3 tiêu chí chung", () => {
    expect(criteriaFor({ requirements, interviewCriteria: [" Tiếng Anh ", ""] })).toEqual(["Tiếng Anh"]);
    expect(criteriaFor({ requirements: "Chỉ mô tả", interviewCriteria: [] })).toEqual(["Giao tiếp", "Thái độ", "Phù hợp văn hóa"]);
    expect(criteriaFor(undefined)).toHaveLength(3);
  });
  it("điểm trung bình bỏ qua tiêu chí chưa chấm", () => {
    expect(averageScore({ scores: [{ criterion: "a", score: 4, note: "" }, { criterion: "b", score: 5, note: "" }, { criterion: "c", score: null, note: "" }] })).toBe(4.5);
    expect(averageScore({ scores: [] })).toBeNull();
  });
});

describe("đồng bộ trường PV cũ và di chuyển dữ liệu", () => {
  it("ưu tiên vòng sắp tới gần nhất; hết vòng sắp tới thì lấy vòng cuối; bỏ vòng hủy", () => {
    const list = [
      iv("a", { round: 1, date: "2026-12-01", status: "Đã PV", recommendation: "Đạt", comment: "Tốt" }),
      iv("b", { round: 2, date: "2026-12-20", time: "10:00", place: "Phòng B", interviewers: ["Minh", "Lan"] }),
      iv("c", { round: 3, date: "2026-12-12", time: "15:00", status: "Hủy" }),
    ];
    expect(legacyFields(list, "2026-12-10")).toEqual({ interviewDate: "2026-12-20", interviewTime: "10:00", interviewPlace: "Phòng B", interviewer: "Minh, Lan", interviewResult: "" });
    expect(legacyFields(list, "2026-12-25")).toMatchObject({ interviewDate: "2026-12-20" }); // vòng cuối (round 2)
    expect(legacyFields([iv("x", { status: "Hủy" })], "2026-12-10")).toEqual({ interviewDate: "", interviewTime: "", interviewPlace: "", interviewer: "", interviewResult: "" });
    expect(legacyFields([], "2026-12-10")).toBeNull();
  });

  it("hồ sơ cũ có ngày PV → vòng 1 (mã cố định, chạy lại không trùng); không đổi hồ sơ không có ngày", () => {
    const data = dataset({
      candidates: [
        candidate("c1", { interviewDate: "2026-12-05", interviewTime: "14:00", interviewPlace: "VP", interviewer: "Lan, Minh", interviewResult: "Đạt, nên lấy", status: "Gửi offer" }),
        candidate("c2", { interviewDate: "2026-12-20", status: "Hẹn PV" }),
        candidate("c3"),
      ],
    });
    const out = fillInterviews(data);
    expect(out.interviews.map((i) => [i.id, i.round, i.status])).toEqual([["pv-c1-1", 1, "Đã PV"], ["pv-c2-1", 1, "Đã hẹn"]]);
    expect(out.interviews[0]).toMatchObject({ date: "2026-12-05", time: "14:00", place: "VP", interviewers: ["Lan", "Minh"], comment: "Đạt, nên lấy" });
    expect(fillInterviews(out)).toBe(out);
  });

  it("nâng cấp IndexedDB v5 → v6: tạo vòng 1 từ hồ sơ cũ, giữ nguyên trường PV cũ", async () => {
    const userId = crypto.randomUUID();
    const v5 = await openDB(`tvn-recruiter-${userId}`, 5, {
      upgrade(db) {
        for (const name of ["jobs", "candidates", "templates", "tasks"]) db.createObjectStore(name, { keyPath: "id" });
        db.createObjectStore("activities", { keyPath: "id" }).createIndex("byCandidate", "candidateId");
        db.createObjectStore("kv");
        db.createObjectStore("cvQueue", { keyPath: "id" });
        db.createObjectStore("cvTexts", { keyPath: "personKey" });
      },
    });
    await v5.put("kv", dataset().settings, "settings");
    await v5.put("kv", { createdAt: "x", lastBackupAt: "", lastChangeAt: "", settingsDirty: false, pristine: false }, "meta");
    await v5.put("candidates", { ...candidate("c1", { interviewDate: "2026-12-05", interviewTime: "14:00" }) });
    v5.close();

    const store = await createLocalStore({ userId });
    expect((await store.list("interviews")).map((i) => [i.id, i.date, i.time])).toEqual([["pv-c1-1", "2026-12-05", "14:00"]]);
    expect(await store.get("candidates", "c1")).toMatchObject({ interviewDate: "2026-12-05", interviewTime: "14:00" });
    store.close();
  });
});

describe("kho: lưu vòng, đồng bộ hồ sơ, nhật ký, SEQUENCE", () => {
  it("tạo vòng tự đánh số, ghi nhật ký, đồng bộ trường cũ; đổi lịch tăng SEQUENCE, đổi nhận xét thì không", async () => {
    const store = await createLocalStore({ userId: crypto.randomUUID() });
    await store.upsert("candidates", { id: "c1", fullName: "An", jobId: "VT001" });
    const r1 = await store.upsert("interviews", { candidateId: "c1", date: "2099-01-05", time: "09:00", interviewers: ["Lan"], place: "VP" });
    const r2 = await store.upsert("interviews", { candidateId: "c1", kind: "Chuyên môn", date: "2099-01-08", time: "14:00" });
    expect([r1.round, r2.round]).toEqual([1, 2]);
    expect(await store.get("candidates", "c1")).toMatchObject({ interviewDate: "2099-01-05", interviewTime: "09:00", interviewer: "Lan" });

    const moved = await store.upsert("interviews", { id: r1.id, time: "10:30" });
    expect(moved.sequence).toBe(1);
    expect((await store.upsert("interviews", { id: r1.id, comment: "ghi chú" })).sequence).toBe(1);
    expect((await store.upsert("interviews", { id: r1.id, status: "Hủy" })).sequence).toBe(2);
    expect(await store.get("candidates", "c1")).toMatchObject({ interviewDate: "2099-01-08", interviewTime: "14:00" });

    const done = await store.upsert("interviews", { id: r2.id, status: "Đã PV", recommendation: "Đạt", scores: [{ criterion: "Giao tiếp", score: 4, note: "" }, { criterion: "Thái độ", score: 5, note: "" }] });
    const log = (await store.listActivities("c1")).filter((a) => a.type === "interview").map((a) => a.content);
    // cùng một giây nên thứ tự các dòng không cố định: kiểm tra theo nội dung
    expect(log).toContain("Hẹn phỏng vấn vòng 1 (HR) 05/01/2099 09:00");
    expect(log).toContain("Đổi lịch vòng 1 (HR) 05/01/2099 10:30");
    expect(log).toContain("Hủy vòng 1 (HR) 05/01/2099 10:30");
    expect(log).toContain("Hoàn tất vòng 2 (Chuyên môn) 08/01/2099 14:00: Đạt, điểm TB 4.5");
    expect(log.some((l) => l.includes("ghi chú"))).toBe(false);
    expect(done.status).toBe("Đã PV");
    expect(await store.get("candidates", "c1")).toMatchObject({ interviewResult: "Đạt" });

    await store.softDelete("interviews", r2.id);
    expect(await store.get("candidates", "c1")).toMatchObject({ interviewDate: "", interviewTime: "" }); // chỉ còn vòng 1 đã hủy → lịch đã hủy không còn trên hồ sơ
    store.close();
  });

  it("vòng phải gắn với hồ sơ có thật", async () => {
    const store = await createLocalStore({ userId: crypto.randomUUID() });
    await expect(store.upsert("interviews", { candidateId: "khong-co", date: "2099-01-01" })).rejects.toThrow();
    store.close();
  });

  it("Excel: sheet PhongVan và cột TieuChiPV đi về nguyên vẹn", async () => {
    const data = dataset({
      jobs: [job("VT9", { interviewCriteria: ["Tiếng Anh", "Kỹ năng bán hàng"] })],
      candidates: [candidate("c1")],
      interviews: [iv("i1", { interviewers: ["Lan", "Minh"], scores: [{ criterion: "Tiếng Anh", score: 4, note: "khá" }], overall: 4, recommendation: "Đạt", comment: "Ổn", sequence: 2, durationMin: 45, updatedAt: "2026-12-09 10:00:00" })],
    });
    const back = (await xlsxToDataset(await datasetToXlsx(data))).data;
    expect(back.interviews).toEqual(data.interviews);
    expect(back.jobs[0].interviewCriteria).toEqual(["Tiếng Anh", "Kỹ năng bán hàng"]);
  });
});

describe("file .ics", () => {
  const now = new Date(Date.UTC(2026, 11, 10, 1, 2, 3));
  const base = {
    interview: iv("i1", { round: 2, kind: "Chuyên môn", time: "09:30", durationMin: 45, place: "Tầng 5, 12 Lê Lợi, Quận 1; phòng họp A", sequence: 1, comment: "NHẬN XÉT KÍN", overall: 5, recommendation: "Đạt" }),
    candidate: candidate("c1", { fullName: "Nguyễn An", email: "an@x.vn", phone: "0911000111", jobTitle: "Kinh doanh", cvLink: "https://drive.example/cv", aiSummary: "Có 3 năm B2B", interviewQuestions: "- Kể về deal lớn nhất\n- Vì sao chuyển việc" }),
    job: { title: "Kinh doanh" },
    settings: { companyName: "ABC", contactEmail: "hr@abc.vn", contactPhone: "0900000000" },
    now,
  };

  it("bản gửi ứng viên đúng chuỗi mong đợi (CRLF, escape , ; \\, múi giờ VN, SEQUENCE)", () => {
    const text = buildIcs({ ...base, audience: "candidate" })!;
    expect(text.endsWith("\r\n")).toBe(true);
    expect(/(?<!\r)\n/.test(text)).toBe(false);
    const expected = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//tuvannghe.com//Nha tuyen dung//VI", "CALSCALE:GREGORIAN", "METHOD:REQUEST",
      "BEGIN:VTIMEZONE", "TZID:Asia/Ho_Chi_Minh", "BEGIN:STANDARD", "DTSTART:19700101T000000", "TZOFFSETFROM:+0700", "TZOFFSETTO:+0700", "TZNAME:+07", "END:STANDARD", "END:VTIMEZONE",
      "BEGIN:VEVENT", "UID:pv-i1-uv@tuvannghe.com", "DTSTAMP:20261210T010203Z",
      "DTSTART;TZID=Asia/Ho_Chi_Minh:20261214T093000", "DTEND;TZID=Asia/Ho_Chi_Minh:20261214T101500",
      "SEQUENCE:1", "STATUS:CONFIRMED", "SUMMARY:Phỏng vấn Kinh doanh — ABC",
      "LOCATION:Tầng 5\\, 12 Lê Lợi\\, Quận 1\\; phòng họp A",
      "DESCRIPTION:Vị trí: Kinh doanh\\nVòng 2 (Chuyên môn)\\nĐịa điểm: Tầng 5\\, 12 Lê Lợi\\, Quận 1\\; phòng họp A\\nLiên hệ: 0900000000 · hr@abc.vn",
      "ORGANIZER;CN=ABC:mailto:hr@abc.vn", "ATTENDEE;CN=Nguyễn An;RSVP=TRUE:mailto:an@x.vn",
      "END:VEVENT", "END:VCALENDAR", "",
    ].join("\r\n");
    expect(unfold(text)).toBe(expected);
    expect(text).not.toContain("NHẬN XÉT KÍN"); // không lộ điểm / nhận xét
  });

  it("gập dòng 75 octet, không cắt giữa ký tự nhiều byte", () => {
    const folded = foldLine("X".repeat(100));
    expect(folded).toBe("X".repeat(75) + "\r\n " + "X".repeat(25));
    const vi = foldLine("ế".repeat(60)); // mỗi ký tự 3 byte
    for (const part of vi.split("\r\n")) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(vi.replace(/\r\n /g, "")).toBe("ế".repeat(60));
    const long = buildIcs({ ...base, audience: "interviewer" })!;
    for (const line of long.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });

  it("escape \\ ; , và xuống dòng", () => {
    expect(escapeText("a\\b;c,d\ne")).toBe("a\\\\b\\;c\\,d\\ne");
  });

  it("bản người phỏng vấn kèm CV và câu hỏi gợi ý, vẫn không có điểm / nhận xét", () => {
    const text = unfold(buildIcs({ ...base, audience: "interviewer" })!);
    expect(text).toContain("UID:pv-i1-pv@tuvannghe.com");
    expect(text).toContain("METHOD:PUBLISH");
    expect(text).not.toContain("METHOD:REQUEST");
    expect(text).not.toContain("ORGANIZER");
    expect(text).toContain("SUMMARY:PV vòng 2: Nguyễn An (Kinh doanh)");
    expect(text).toContain("CV: https://drive.example/cv");
    expect(text).toContain("Kể về deal lớn nhất");
    expect(text).not.toContain("NHẬN XÉT KÍN");
    expect(text).not.toContain("ATTENDEE");
  });

  it("link họp online vào URL và DESCRIPTION; hủy → METHOD:CANCEL; chưa có ngày → null", () => {
    const online = { ...base, interview: iv("i2", { place: "https://meet.example/abc" }), audience: "candidate" as const };
    const text = unfold(buildIcs(online)!);
    expect(text).toContain("URL:https://meet.example/abc");
    expect(text).toContain("Link họp: https://meet.example/abc");
    const cancelled = unfold(buildIcs({ ...base, interview: iv("i3", { status: "Hủy", sequence: 3 }), audience: "candidate" })!);
    expect(cancelled).toContain("METHOD:CANCEL");
    expect(cancelled).toContain("STATUS:CANCELLED");
    expect(cancelled).toContain("SEQUENCE:3");
    expect(buildIcs({ ...base, interview: iv("i4", { date: "" }), audience: "candidate" })).toBeNull();
  });

  it("hai bản có UID khác nhau (vào cùng một lịch thành hai sự kiện); bản ứng viên giữ REQUEST + ORGANIZER + ATTENDEE", () => {
    const uv = unfold(buildIcs({ ...base, audience: "candidate" })!);
    const pv = unfold(buildIcs({ ...base, audience: "interviewer" })!);
    const uid = (t: string) => t.match(/UID:(\S+)/)![1];
    expect(uid(uv)).toBe("pv-i1-uv@tuvannghe.com");
    expect(uid(pv)).toBe("pv-i1-pv@tuvannghe.com");
    expect(uid(uv)).not.toBe(uid(pv));
    expect(uv).toContain("METHOD:REQUEST");
    expect(uv).toContain("ORGANIZER;CN=ABC:mailto:hr@abc.vn");
    expect(uv).toContain("ATTENDEE;CN=Nguyễn An;RSVP=TRUE:mailto:an@x.vn");
    // SEQUENCE giống nhau (cùng lịch), mỗi bản tự tăng khi đổi lịch
    expect(uv).toContain("SEQUENCE:1");
    expect(pv).toContain("SEQUENCE:1");
  });

  it("hủy: cả hai bản đều METHOD:CANCEL và STATUS:CANCELLED, giữ UID riêng", () => {
    const cancelled = { ...base, interview: iv("i1", { status: "Hủy", sequence: 4 }) };
    for (const [audience, suffix] of [["candidate", "uv"], ["interviewer", "pv"]] as const) {
      const t = unfold(buildIcs({ ...cancelled, audience })!);
      expect(t).toContain("METHOD:CANCEL");
      expect(t).toContain("STATUS:CANCELLED");
      expect(t).toContain("SEQUENCE:4");
      expect(t).toContain(`UID:pv-i1-${suffix}@tuvannghe.com`);
    }
  });

  it("link Google Calendar của người phỏng vấn không chứa SĐT, email, tóm tắt AI, câu hỏi gợi ý hay link CV", () => {
    const url = googleCalendarUrl({ ...base, audience: "interviewer" })!;
    const text = decodeURIComponent(url.replace(/\+/g, " "));
    for (const secret of ["0911000111", "an@x.vn", "Có 3 năm B2B", "Kể về deal lớn nhất", "drive.example"]) expect(text).not.toContain(secret);
    expect(text).toContain("Ứng viên: Nguyễn An");
    expect(text).toContain("Vị trí: Kinh doanh");
    expect(text).toContain("Vòng 2 (Chuyên môn)");
    expect(text).toContain("Tầng 5, 12 Lê Lợi");
    // nhưng đầy đủ chi tiết vẫn có trong file .ics
    expect(unfold(buildIcs({ ...base, audience: "interviewer" })!)).toContain("Kể về deal lớn nhất");
  });

  it("link họp online có trong mô tả link Google Calendar", () => {
    const url = googleCalendarUrl({ ...base, interview: iv("i2", { place: "https://meet.example/abc" }), audience: "interviewer" })!;
    expect(new URL(url).searchParams.get("details")).toContain("Link họp: https://meet.example/abc");
  });

  it("giờ kết thúc qua nửa đêm sang ngày sau; chưa có giờ → 9:00; link Google Calendar", () => {
    expect(localRange({ date: "2026-12-14", time: "23:30", durationMin: 60 })).toEqual({ start: "20261214T233000", end: "20261215T003000" });
    expect(localRange({ date: "2026-12-14", time: "", durationMin: 30 })).toEqual({ start: "20261214T090000", end: "20261214T093000" });
    const url = new URL(googleCalendarUrl({ ...base, audience: "candidate" })!);
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("dates")).toBe("20261214T093000/20261214T101500");
    expect(url.searchParams.get("ctz")).toBe("Asia/Ho_Chi_Minh");
  });

  it("phiếu in có tên, tiêu chí và câu hỏi gợi ý, và chặn chèn HTML", () => {
    const html = interviewSheetHtml({ candidate: { ...base.candidate, fullName: "<b>An</b>" }, interview: base.interview, criteria: ["Giao tiếp", "Thái độ"], settings: { companyName: "ABC" } });
    expect(html).toContain("&lt;b&gt;An&lt;/b&gt;");
    expect(html).not.toContain("<b>An</b>");
    expect(html).toContain("Giao tiếp");
    expect(html).toContain("Kể về deal lớn nhất");
  });
});

describe("trùng giờ và tuần lịch", () => {
  it("chỉ báo khi cùng ngày, chồng giờ và cùng người PV; bỏ vòng hủy / không giờ", () => {
    const list = [
      iv("a", { time: "09:00", durationMin: 60, interviewers: ["Lan", "Minh"] }),
      iv("b", { time: "09:30", durationMin: 60, interviewers: ["minh "] }),
      iv("c", { time: "10:00", durationMin: 60, interviewers: ["Lan"] }), // liền ngay sau a: không trùng
      iv("d", { time: "09:15", interviewers: ["Lan"], status: "Hủy" }),
      iv("e", { time: "", interviewers: ["Lan"] }),
      iv("f", { date: "2026-12-15", time: "09:00", interviewers: ["Lan"] }),
    ];
    const found = findConflicts(list);
    expect(found.map((c) => [c.a.id, c.b.id, c.person.trim().toLowerCase()])).toEqual([["a", "b", "minh"], ["b", "c", "minh"].filter(() => false)].filter((x) => x.length)[0] ? [["a", "b", "minh"]] : []);
  });

  it("tuần bắt đầu thứ Hai", () => {
    expect(weekStart("2026-12-10")).toBe("2026-12-07"); // thứ Năm
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // Chủ nhật
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
    expect(weekDays("2026-12-07")[6]).toBe("2026-12-13");
  });
});

describe("báo cáo", () => {
  it("tỷ lệ đến phỏng vấn và số vòng trung bình trên mỗi người nhận việc", () => {
    const data = dataset({
      candidates: [candidate("h1", { status: "Đã nhận việc" }), candidate("h2", { status: "Đã nhận việc" }), candidate("n1", { status: "Đã PV" })],
      interviews: [
        iv("1", { candidateId: "h1", status: "Đã PV" }), iv("2", { candidateId: "h1", round: 2, status: "Đã PV" }),
        iv("3", { candidateId: "h2", status: "Đã PV" }),
        iv("4", { candidateId: "n1", status: "Ứng viên không đến" }), iv("5", { candidateId: "n1", round: 2, status: "Hủy" }),
        iv("6", { candidateId: "n1", round: 3, status: "Đã hẹn" }),
      ],
    });
    const r = computeReport(data, {}, "2026-12-10");
    expect([r.attended, r.attendanceBase]).toEqual([3, 4]);
    expect(r.avgRoundsPerHire).toBe(1.5);
    const none = computeReport(dataset({ candidates: [candidate("h1", { status: "Đã nhận việc" })] }), {}, "2026-12-10");
    expect(none.avgRoundsPerHire).toBeNull();
    expect(none.attendanceBase).toBe(0);
  });
});

describe("giao diện", () => {
  let userId = "";
  beforeEach(async () => {
    userId = crypto.randomUUID();
    const store = await createLocalStore({ userId });
    await store.saveSettings({ currentUserName: "Lan", companyName: "ABC" });
    await store.upsert("candidates", { id: "u1", fullName: "Trần An", phone: "0911000111", jobId: "VT001", status: "Đã liên hệ" });
    store.close();
  });
  afterEach(cleanup);
  const mount = (page: ReactNode) => render(<RecruiterShell userId={userId}>{page}</RecruiterShell>);

  it("thêm vòng PV trong hồ sơ → gợi ý Hẹn PV; nhập phiếu → gợi ý Đã PV; hồ sơ đồng bộ", async () => {
    mount(<CandidatesPage />);
    fireEvent.click(await screen.findByText("Trần An", { selector: "td button" }));
    const drawer = () => within(screen.getByRole("dialog"));
    fireEvent.click(drawer().getByRole("tab", { name: /^Phỏng vấn/ }));
    fireEvent.click(drawer().getByRole("button", { name: "+ Thêm vòng" }));
    fireEvent.change(drawer().getByLabelText("Ngày phỏng vấn"), { target: { value: "2099-03-02" } });
    fireEvent.change(drawer().getByLabelText("Giờ phỏng vấn"), { target: { value: "09:00" } });
    fireEvent.change(drawer().getByLabelText(/Người PV/), { target: { value: "Lan, Minh" } });
    fireEvent.click(drawer().getByRole("button", { name: "Lưu vòng" }));

    fireEvent.click(await screen.findByRole("button", { name: "Chuyển sang Hẹn PV" }));
    await waitFor(async () => {
      const s = await createLocalStore({ userId });
      const c = await s.get("candidates", "u1");
      s.close();
      expect(c).toMatchObject({ status: "Hẹn PV", interviewDate: "2099-03-02", interviewTime: "09:00", interviewer: "Lan, Minh" });
    });

    fireEvent.click(await drawer().findByRole("button", { name: "Sửa / chấm điểm" }));
    fireEvent.change(drawer().getByLabelText("Trạng thái vòng"), { target: { value: "Đã PV" } });
    fireEvent.change(drawer().getByLabelText("Điểm: Giao tiếp"), { target: { value: "4" } });
    fireEvent.change(drawer().getByLabelText("Kết luận"), { target: { value: "Đạt" } });
    fireEvent.click(drawer().getByRole("button", { name: "Lưu vòng" }));
    await screen.findByRole("button", { name: "Chuyển sang Đã PV" });

    const s = await createLocalStore({ userId });
    const [round] = await s.list("interviews");
    expect(round).toMatchObject({ status: "Đã PV", recommendation: "Đạt", round: 1 });
    expect(round.scores).toEqual([{ criterion: "Giao tiếp", score: 4, note: "" }]);
    s.close();
    expect(drawer().getByText(/Điểm TB tiêu chí:/)).toBeTruthy();
  }, 20_000);

  it("trang Lịch PV: hiện vòng trong tuần, cảnh báo trùng giờ cùng người, lọc theo người", async () => {
    const store = await createLocalStore({ userId });
    await store.upsert("candidates", { id: "u2", fullName: "Lê Bình", jobId: "VT001" });
    const monday = weekStart(new Date().toISOString().slice(0, 10));
    const day = weekDays(monday)[2];
    await store.upsert("interviews", { candidateId: "u1", date: day, time: "09:00", interviewers: ["Lan"] });
    await store.upsert("interviews", { candidateId: "u2", date: day, time: "09:30", interviewers: ["Lan"] });
    store.close();
    mount(<InterviewCalendarPage />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Trùng giờ");
    expect(alert.textContent).toContain("Lan");
    fireEvent.change(screen.getByLabelText("Người phỏng vấn"), { target: { value: "Lan" } });
    expect(screen.getAllByText(/Trần An/).length).toBeGreaterThan(0);
  });
});
