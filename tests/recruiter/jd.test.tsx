// @vitest-environment jsdom
/** AI soạn JD: prompt, parse kết quả, cảnh báo phân biệt đối xử, route, giới hạn lượt, giao diện. */
import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as jdRoute } from "../../src/app/api/nhatuyendung/ai/jd/route";
import JobsPage from "../../src/app/nhatuyendung/app/vi-tri/page";
import RecruiterShell from "../../src/components/recruiter/RecruiterShell";
import { AiResultError, parseJdResult } from "../../src/lib/recruiter/ai/parseResult";
import { buildJdPrompt } from "../../src/lib/recruiter/ai/prompts";
import { aiConfigKey } from "../../src/lib/recruiter/ai/config";
import { discriminationWarnings, jdToFormFields } from "../../src/lib/recruiter/jd";
import { criteriaFor, requiredCriteria } from "../../src/lib/recruiter/interviews";
import { RATE_LIMITS, resetRateLimits } from "../../src/lib/recruiter/server/api";
import { createLocalStore } from "../../src/lib/recruiter/store/localStore";

let user: { id: string } | null;
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseRouteServerClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) }, rpc }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/nhatuyendung/app/vi-tri",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

const KEY = "sk-test-SECRET-KEY-123456";
const GOOD = {
  title: "Nhân viên kinh doanh B2B",
  summary: "Tìm kiếm và chăm sóc khách hàng doanh nghiệp.",
  responsibilities: ["Tìm khách hàng mới", "Báo giá và chốt hợp đồng"],
  requirements_required: ["Tối thiểu 1 năm bán hàng B2B", "Giao tiếp tốt"],
  requirements_preferred: ["Đã làm ngành phần mềm"],
  benefits: ["BHXH đầy đủ"],
  interview_criteria: ["Kinh nghiệm B2B", "Kỹ năng đàm phán"],
  warnings: [],
};

describe("kết quả AI", () => {
  it("đọc JSON trong khối ```json, thiếu danh sách thì để rỗng", () => {
    const r = parseJdResult("Đây là JD:\n```json\n" + JSON.stringify(GOOD) + "\n```");
    expect(r).toMatchObject({ title: GOOD.title, requirements_required: GOOD.requirements_required, warnings: [] });
    const minimal = parseJdResult(JSON.stringify({ title: "Kế toán", summary: "Làm sổ sách" }));
    expect(minimal.responsibilities).toEqual([]);
    expect(minimal.interview_criteria).toEqual([]);
  });

  it("đọc cả danh sách dạng một chuỗi và cảnh báo của AI", () => {
    const r = parseJdResult(JSON.stringify({ ...GOOD, benefits: "Thưởng tháng 13", warnings: ["Yêu cầu giới tính: nên bỏ"] }));
    expect(r.benefits).toEqual(["Thưởng tháng 13"]);
    expect(r.warnings).toEqual(["Yêu cầu giới tính: nên bỏ"]);
  });

  it.each([
    ["không phải JSON", "xin chào"],
    ["thiếu tên vị trí", JSON.stringify({ ...GOOD, title: "" })],
    ["không có nội dung", JSON.stringify({ title: "Kế toán" })],
  ])("từ chối: %s", (_name, text) => {
    expect(() => parseJdResult(text)).toThrow(AiResultError);
  });
});

describe("cảnh báo phân biệt đối xử (kiểm tra tại máy)", () => {
  it("mô tả 'nữ, dưới 30 tuổi' có cảnh báo giới tính và độ tuổi", () => {
    const w = discriminationWarnings("Cần nhân viên nữ, dưới 30 tuổi, ưa nhìn, biết bán hàng");
    expect(w.join("|")).toContain("giới tính");
    expect(w.join("|")).toContain("độ tuổi");
    expect(w.join("|")).toContain("ngoại hình");
  });
  it.each(["Cần người có 3 năm kinh nghiệm bán hàng B2B", "Làm việc tại Việt Nam, thị trường Nam Á", "Có tuổi nghề, am hiểu sản phẩm"])("không báo nhầm: %s", (text) => {
    expect(discriminationWarnings(text)).toEqual([]);
  });
  it("hôn nhân, quê quán, tôn giáo", () => {
    expect(discriminationWarnings("độc thân, quê quán Hà Nội, theo đạo Phật")).toHaveLength(3);
  });
});

describe("điền vào form Vị trí", () => {
  it("tách BẮT BUỘC / ƯU TIÊN và điền tiêu chí phỏng vấn; khớp cách chấm của vòng 2", () => {
    const f = jdToFormFields(parseJdResult(JSON.stringify(GOOD)), "Kinh doanh");
    expect(f.title).toBe(GOOD.title);
    expect(f.department).toBe("Kinh doanh");
    expect(f.requirements).toBe("BẮT BUỘC:\n- Tối thiểu 1 năm bán hàng B2B\n- Giao tiếp tốt\nƯU TIÊN:\n- Đã làm ngành phần mềm");
    expect(f.description).toContain("Trách nhiệm:\n- Tìm khách hàng mới");
    expect(f.description).toContain("Quyền lợi:\n- BHXH đầy đủ");
    expect(f.criteriaText.split("\n")).toEqual(["Kinh nghiệm B2B", "Kỹ năng đàm phán"]);
    // nội dung sinh ra được phần chấm CV / phỏng vấn đọc lại đúng
    expect(requiredCriteria(f.requirements)).toEqual(["Tối thiểu 1 năm bán hàng B2B", "Giao tiếp tốt"]);
    expect(criteriaFor({ requirements: f.requirements, interviewCriteria: f.criteriaText.split("\n") })).toEqual(["Kinh nghiệm B2B", "Kỹ năng đàm phán"]);
  });
  it("không có ưu tiên thì không in mục ƯU TIÊN trống", () => {
    const f = jdToFormFields(parseJdResult(JSON.stringify({ ...GOOD, requirements_preferred: [], benefits: [] })));
    expect(f.requirements).not.toContain("ƯU TIÊN");
    expect(f.description).not.toContain("Quyền lợi");
  });
  it("prompt cấm yêu cầu phân biệt đối xử và nhúng mô tả người dùng", () => {
    const p = buildJdPrompt({ title: "Lễ tân", department: "HC", level: "NV", brief: "cần bạn nữ dưới 30 tuổi", location: "HCM", salary: "" });
    expect(p).toContain("KHÔNG đưa vào JD yêu cầu phân biệt đối xử");
    expect(p).toContain("warnings");
    expect(p).toContain("cần bạn nữ dưới 30 tuổi");
    expect(p).not.toContain("Mức lương (nếu có):");
  });
});

describe("route /api/nhatuyendung/ai/jd", () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    user = { id: "u1" };
    resetRateLimits();
    rpc.mockReset();
    rpc.mockResolvedValue({ data: [{ allowed: true, retry_after_seconds: 0 }], error: null });
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const post = (payload: unknown, key: string | null = KEY) =>
    new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "application/json", ...(key ? { "x-user-ai-key": key } : {}) },
      body: JSON.stringify(payload),
    });
  const body = { input: { title: "Sales", brief: "bán hàng B2B" }, provider: "openai", model: "gpt-6-luna" };
  const answer = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }));

  it("trả kết quả đã kiểm tra, dùng bucket riêng 'jd', không lưu key", async () => {
    fetchMock.mockResolvedValue(answer(JSON.stringify(GOOD)));
    const response = await jdRoute(post(body));
    expect(response.status).toBe(200);
    expect(((await response.json()) as { result: { title: string } }).result.title).toBe(GOOD.title);
    expect(rpc.mock.calls.map(([name, args]) => [name, args.p_bucket, args.p_window, args.p_limit])).toEqual([["recruiter_hit", "jd", "hour", RATE_LIMITS.jd.hour]]);
    const sent = String(fetchMock.mock.calls[0][1]?.body);
    expect(sent).toContain("bán hàng B2B");
  });

  it("đầu vào sai → 400; chưa đăng nhập → không tốn lượt; AI trả rác → 502", async () => {
    expect((await jdRoute(post({ ...body, input: { title: "", brief: "x" } }))).status).toBe(400);
    expect((await jdRoute(post({ ...body, input: { title: "A", brief: "x".repeat(3_001) } }))).status).toBe(400);
    expect((await jdRoute(post(body, null))).status).toBe(400);
    fetchMock.mockResolvedValue(answer("không phải JSON"));
    expect((await jdRoute(post(body))).status).toBe(502);
    user = null;
    rpc.mockClear();
    expect((await jdRoute(post(body))).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("migration SQL: bucket jd", () => {
  const read = (name: string) => readFileSync(join(process.cwd(), "supabase", name), "utf8");
  const A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  let db: PGlite;
  const hit = async (bucket: string) => (await db.query<{ allowed: boolean }>("select * from recruiter_hit($1, 5)", [bucket])).rows[0];
  const asUser = async () => {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [A]);
    await db.exec("set role authenticated");
  };

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      create role anon; create role authenticated; create schema auth;
      create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    `);
    await db.exec(read("migrations/20261209_recruiter_rate_limits.sql"));
  });
  afterAll(() => db.close());

  it("trước migration mới: bucket jd bị từ chối; sau migration: được dùng; hoàn tác: bị từ chối lại", async () => {
    await asUser();
    await expect(hit("jd")).rejects.toThrow(/unknown bucket/);
    await db.exec("reset role");
    await db.exec(read("migrations/20261210_recruiter_rate_limits_jd.sql"));
    await asUser();
    expect((await hit("jd")).allowed).toBe(true);
    expect((await hit("analyze")).allowed).toBe(true); // bucket cũ vẫn dùng được
    await expect(hit("khong-co")).rejects.toThrow(/unknown bucket/);
    // quyền: người dùng đăng nhập gọi được hàm; anon thì không
    await db.exec("reset role");
    await db.exec("set role anon");
    await expect(hit("jd")).rejects.toThrow();
    await db.exec("reset role");
    await db.exec(read("migrations/20261210_recruiter_rate_limits_jd.sql")); // chạy lại không lỗi
    await db.exec(read("rollbacks/20261210_recruiter_rate_limits_jd_down.sql"));
    await asUser();
    await expect(hit("jd")).rejects.toThrow(/unknown bucket/);
    expect((await hit("analyze")).allowed).toBe(true);
  });
});

describe("giao diện", () => {
  let userId = "";
  beforeEach(async () => {
    userId = crypto.randomUUID();
    const store = await createLocalStore({ userId });
    await store.saveSettings({ currentUserName: "Lan" });
    store.close();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });
  const mount = (page: ReactNode) => render(<RecruiterShell userId={userId}>{page}</RecruiterShell>);

  it("chế độ copy-dán: dán kết quả → xem trước, cảnh báo → dùng nội dung → form điền sẵn và lưu được", async () => {
    mount(<JobsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Soạn JD bằng AI" }));
    fireEvent.change(screen.getAllByLabelText("Tên vị trí *")[0], { target: { value: "Nhân viên kinh doanh B2B" } });
    fireEvent.change(screen.getByLabelText(/Mô tả ngắn/), { target: { value: "Cần nữ, dưới 30 tuổi, bán hàng B2B" } });
    Object.assign(navigator, { clipboard: { writeText: async () => {} } });
    fireEvent.click(screen.getByRole("button", { name: "1) Copy yêu cầu cho AI" }));
    fireEvent.change(await screen.findByLabelText("2) Dán kết quả AI"), { target: { value: "```json\n" + JSON.stringify(GOOD) + "\n```" } });
    fireEvent.click(screen.getByRole("button", { name: "Đọc kết quả" }));
    const alert = await screen.findByText(/yêu cầu có thể phân biệt đối xử/);
    expect(alert.parentElement!.textContent).toContain("giới tính");
    expect(alert.parentElement!.textContent).toContain("độ tuổi");

    fireEvent.click(screen.getByRole("button", { name: "Dùng nội dung này" }));
    await waitFor(() => expect((screen.getByLabelText(/Tên vị trí/) as HTMLInputElement).value).toBe(GOOD.title));
    expect((screen.getByLabelText(/Yêu cầu \(ghi rõ/) as HTMLTextAreaElement).value).toContain("BẮT BUỘC:\n- Tối thiểu 1 năm bán hàng B2B");
    expect((screen.getByLabelText(/Tiêu chí chấm phỏng vấn/) as HTMLTextAreaElement).value).toBe("Kinh nghiệm B2B\nKỹ năng đàm phán");

    fireEvent.click(screen.getByRole("button", { name: "Lưu vị trí" }));
    await waitFor(async () => {
      const s = await createLocalStore({ userId });
      const jobs = await s.list("jobs");
      s.close();
      expect(jobs.find((j) => j.title === GOOD.title)?.interviewCriteria).toEqual(["Kinh nghiệm B2B", "Kỹ năng đàm phán"]);
    });
  }, 20_000);

  it("chế độ API: gọi route với key, hiện kết quả", async () => {
    localStorage.setItem(aiConfigKey(userId), JSON.stringify({ mode: "api", provider: "openai", keys: { openai: KEY } }));
    const sent: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      sent.push({ url, init });
      return new Response(JSON.stringify({ result: GOOD }));
    });
    mount(<JobsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Soạn JD bằng AI" }));
    fireEvent.change(screen.getAllByLabelText("Tên vị trí *")[0], { target: { value: "Sales" } });
    fireEvent.click(screen.getByRole("button", { name: "Soạn JD" }));
    await screen.findByText(GOOD.summary);
    expect(sent[0].url).toBe("/api/nhatuyendung/ai/jd");
    expect(sent[0].init.headers).toMatchObject({ "x-user-ai-key": KEY });
    expect(screen.queryByText(/yêu cầu có thể phân biệt đối xử/)).toBeNull();
  }, 20_000);
});
