import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as analyze } from "../../src/app/api/nhatuyendung/ai/analyze/route";
import { POST as rewrite } from "../../src/app/api/nhatuyendung/ai/rewrite/route";
import { POST as testKey } from "../../src/app/api/nhatuyendung/ai/test/route";
import { POST as extract } from "../../src/app/api/nhatuyendung/extract/route";
import { RATE_LIMITS, resetRateLimits } from "../../src/lib/recruiter/server/api";
import { makeDocx, makePdf } from "../m3/helpers";

let user: { id: string } | null;
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseRouteServerClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) }, rpc }),
}));
const allowed = { data: [{ allowed: true, retry_after_seconds: 0 }], error: null };
const blocked = (seconds: number) => ({ data: [{ allowed: false, retry_after_seconds: seconds }], error: null });

const KEY = "sk-test-SECRET-KEY-123456";
const CV_MARK = "NOI-DUNG-CV-BI-MAT";
const consoleSpies = (["log", "info", "warn", "error", "debug", "trace"] as const).map((m) => vi.spyOn(console, m));
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  user = { id: "u1" };
  resetRateLimits();
  rpc.mockReset();
  rpc.mockResolvedValue(allowed);
  consoleSpies.forEach((s) => s.mockImplementation(() => {}));
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  // không log gì chứa key hay nội dung CV
  const logged = JSON.stringify(consoleSpies.flatMap((s) => s.mock.calls));
  expect(logged).not.toContain(KEY);
  expect(logged).not.toContain(CV_MARK);
  consoleSpies.forEach((s) => s.mockClear());
  vi.unstubAllGlobals();
});

const body = { jd: { title: "Sales" }, cvText: CV_MARK, provider: "openai", model: "gpt-6-luna" };

const post = (payload: unknown, key: string | null = KEY) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "content-type": "application/json", ...(key === null ? {} : { "x-user-ai-key": key }) },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });

const upload = (file: Blob | null, name = "cv.docx") => {
  const form = new FormData();
  if (file) form.set("file", file, name);
  return new Request("http://localhost/api", { method: "POST", body: form });
};

const openAiAnswer = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }));

async function expectError(response: Response, status: number, error: string) {
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const data = await response.json();
  expect(data.error).toBe(error);
  expect(JSON.stringify(data)).not.toContain("SECRET");
  return data;
}

describe("API nhà tuyển dụng", () => {
  it("401 khi chưa đăng nhập, không gọi AI", async () => {
    user = null;
    for (const response of [await analyze(post(body)), await rewrite(post(body)), await testKey(post(body)), await extract(upload(null))]) {
      await expectError(response, 401, "AUTH_REQUIRED");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["JSON hỏng", "{"],
    ["thiếu JD", { ...body, jd: undefined }],
    ["CV quá dài", { ...body, cvText: "a".repeat(30_001) }],
    ["JD quá dài", { ...body, jd: { title: "x", requirements: "a".repeat(10_000) } }],
    ["nhà cung cấp lạ", { ...body, provider: "compat" }],
    ["model chứa đường dẫn", { ...body, model: "../../x" }],
  ])("400 khi %s", async (_, payload) => {
    await expectError(await analyze(post(payload)), 400, "INVALID_INPUT");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("400 khi thiếu key hoặc key có ký tự lạ", async () => {
    await expectError(await analyze(post(body, null)), 400, "INVALID_INPUT");
    await expectError(await analyze(post(body, "sk SECRET co khoang trang")), 400, "KEY_INVALID");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("gửi key tới đúng URL cố định và trả kết quả đã kiểm tra", async () => {
    fetchMock.mockResolvedValue(openAiAnswer('```json\n{"diem_phu_hop":70,"tom_tat":"ổn"}\n```'));
    const response = await analyze(post(body));
    expect(response.status).toBe(200);
    expect((await response.json()).result).toMatchObject({ diem_phu_hop: 70, xep_loai: "B" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect(init).toMatchObject({ redirect: "error", headers: { authorization: `Bearer ${KEY}` } });
    expect(JSON.parse(init!.body as string).response_format).toEqual({ type: "json_object" });
  });

  it.each([
    ["anthropic", "https://api.anthropic.com/v1/messages", { content: [{ type: "thinking" }, { type: "text", text: "OK" }] }],
    ["gemini", "https://generativelanguage.googleapis.com/v1beta/models/m-1:generateContent", { candidates: [{ content: { parts: [{ text: "OK" }] } }] }],
  ])("kiểm tra key với %s", async (provider, url, answer) => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(answer)));
    expect((await testKey(post({ provider, model: "m-1" }))).status).toBe(200);
    expect(fetchMock.mock.calls[0][0]).toBe(url);
  });

  it.each([
    [401, "", 400, "KEY_INVALID", "API key không hợp lệ."],
    [400, "API_KEY_INVALID", 400, "KEY_INVALID", "API key không hợp lệ."],
    [429, "", 429, "QUOTA", "Tài khoản AI đã hết hạn mức hoặc bị giới hạn tốc độ."],
    [404, "", 400, "MODEL_NOT_FOUND", "Không tìm thấy model"],
    [500, "", 502, "PROVIDER_ERROR", "Không gọi được AI"],
  ])("lỗi %i của nhà cung cấp được đổi thành thông báo an toàn", async (upstream, text, status, code, message) => {
    fetchMock.mockResolvedValue(new Response(`${text} Incorrect API key provided: ${KEY}`, { status: upstream }));
    const data = await expectError(await analyze(post(body)), status, code);
    expect(data.message).toContain(message);
  });

  it("lỗi mạng, quá thời gian và kết quả rác không lộ chi tiết", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError(`invalid header ${KEY}`));
    await expectError(await analyze(post(body)), 502, "PROVIDER_ERROR");
    fetchMock.mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"));
    await expectError(await analyze(post(body)), 504, "TIMEOUT");
    fetchMock.mockResolvedValueOnce(openAiAnswer("không phải JSON"));
    await expectError(await analyze(post(body)), 502, "BAD_AI_RESULT");
  });

  it("viết lại tin nhắn: kiểm tra đầu vào và trả văn bản", async () => {
    const input = { text: CV_MARK, provider: "openai", model: "gpt-6-luna" };
    await expectError(await rewrite(post({ ...input, text: "a".repeat(5_001) })), 400, "INVALID_INPUT");
    fetchMock.mockResolvedValue(openAiAnswer("  Chào bạn!  "));
    const response = await rewrite(post(input));
    expect(await response.json()).toEqual({ text: "Chào bạn!" });
    expect(JSON.parse(fetchMock.mock.calls[0][1]!.body as string).response_format).toBeUndefined();
  });

  describe("giới hạn lượt gọi", () => {
    it("database chặn: 429 kèm Retry-After đúng số giây, không gọi nhà cung cấp AI", async () => {
      rpc.mockResolvedValue(blocked(1234));
      const response = await analyze(post(body));
      expect(response.headers.get("retry-after")).toBe("1234");
      const data = await expectError(response, 429, "RATE_LIMIT");
      expect(data.message).toContain("trong giờ này");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("hết lượt theo ngày: thông báo theo giờ, Retry-After theo giây", async () => {
      rpc.mockResolvedValueOnce(allowed).mockResolvedValueOnce(blocked(7200));
      const response = await analyze(post(body));
      expect(response.headers.get("retry-after")).toBe("7200");
      expect((await expectError(response, 429, "RATE_LIMIT")).message).toBe("Bạn đã dùng hết lượt trong ngày hôm nay. Hãy thử lại sau 2 giờ.");
      expect(rpc.mock.calls.map(([, args]) => args.p_window)).toEqual(["hour", "day"]);
    });

    it.each([
      [extract, () => upload(null), "extract", [["hour", 200], ["day", 500]]],
      [analyze, () => post(body), "analyze", [["hour", 60], ["day", 300]]],
      [rewrite, () => post({ text: "x", provider: "openai", model: "gpt-6-luna" }), "rewrite", [["hour", 60]]],
      [testKey, () => post(body), "test", [["hour", 20]]],
    ] as const)("mỗi route gọi đúng loại và mức giới hạn (%#)", async (route, request, bucket, windows) => {
      fetchMock.mockResolvedValue(openAiAnswer("OK"));
      await route(request());
      expect(rpc.mock.calls.map(([name, args]) => [name, args.p_bucket, args.p_window, args.p_limit])).toEqual(
        windows.map(([window, limit]) => ["recruiter_hit", bucket, window, limit]),
      );
    });

    it("chưa đăng nhập thì không tốn lượt", async () => {
      user = null;
      await analyze(post(body));
      expect(rpc).not.toHaveBeenCalled();
    });

    it.each([
      ["lỗi trả về", () => rpc.mockResolvedValue({ data: null, error: { message: "function recruiter_hit does not exist" } })],
      ["ném ngoại lệ", () => rpc.mockRejectedValue(new Error("network"))],
      ["dữ liệu lạ", () => rpc.mockResolvedValue({ data: [{ allowed: "yes" }], error: null })],
      ["không có dòng nào", () => rpc.mockResolvedValue({ data: [], error: null })],
    ])("RPC %s: vẫn cho dùng nhưng áp giới hạn dự phòng trong bộ nhớ, tính riêng từng người", async (_, breakRpc) => {
      breakRpc();
      fetchMock.mockImplementation(async () => openAiAnswer("OK"));
      const limit = RATE_LIMITS.test.hour!;
      for (let i = 0; i < limit; i++) expect((await testKey(post(body))).status).toBe(200);
      const over = await testKey(post(body));
      expect(over.headers.get("retry-after")).toBeTruthy();
      await expectError(over, 429, "RATE_LIMIT");
      user = { id: "u2" };
      expect((await testKey(post(body))).status).toBe(200);
      // cảnh báo vận hành (không chứa dữ liệu người dùng) để biết chưa chạy migration
      expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("recruiter_hit"));
    });
  });

  it("đọc CV DOCX và trích liên hệ", async () => {
    const docx = makeDocx([
      "Nguyễn Văn An",
      `Email: an.nguyen@example.com - Điện thoại: 0912 345 678 - ${CV_MARK}`,
      "Kinh nghiệm: 3 năm bán hàng doanh nghiệp, quản lý danh mục khách hàng, đạt chỉ tiêu doanh số liên tục.",
      "Kỹ năng: giao tiếp, đàm phán, sử dụng CRM, lập kế hoạch bán hàng theo quý và báo cáo tuần.",
    ]);
    const response = await extract(upload(new Blob([docx as BlobPart])));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ email: "an.nguyen@example.com", phone: "0912345678" });
  });

  it("đọc CV PDF", async () => {
    // chia nhiều dòng: chữ tràn khỏi trang PDF sẽ không được trích
    const text = ["Tran Thi Binh", "binh@example.com - 0987654321", ...Array(6).fill("Sales experience B2B, negotiation, CRM, reporting.")].join("\n");
    const response = await extract(upload(new Blob([makePdf(text) as BlobPart]), "cv.pdf"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ email: "binh@example.com", phone: "0987654321" });
  });

  it("báo lỗi file thân thiện", async () => {
    await expectError(await extract(upload(null)), 400, "INVALID_INPUT");
    await expectError(await extract(upload(new Blob(["văn bản thường"]), "cv.txt")), 422, "UNSUPPORTED_TYPE");
    await expectError(await extract(upload(new Blob([new Uint8Array(4 * 1024 * 1024 + 1)]))), 413, "FILE_TOO_LARGE");
    const short = await extract(upload(new Blob([makeDocx(["Ngắn quá"]) as BlobPart])));
    expect((await expectError(short, 422, "NO_TEXT")).message).toContain("dán nội dung CV");
  });
});
