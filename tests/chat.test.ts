/** Chat dài hơn 20 tin: AI vẫn phải đọc được tin mới nhất. OpenAI và Supabase được giả lập. */
import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";

type Row = Record<string, any>;
const THREAD = "00000000-0000-4000-8000-000000000001";
const messages: Row[] = Array.from({ length: 30 }, (_, i) => ({ id: i, user_id: "u", thread_id: THREAD, role: i % 2 ? "assistant" : "user", content: `tin ${i}`, created_at: i }));

function query(table: string) {
  const tests: ((row: Row) => boolean)[] = [];
  let ascending = true;
  let max = Infinity;
  const q: Row = {
    select: () => q,
    update: () => q,
    eq: (key: string, value: unknown) => (tests.push((row) => row[key] === value), q),
    order: (_key: string, options: { ascending: boolean }) => ((ascending = options.ascending), q),
    limit: (value: number) => ((max = value), q),
    insert: async (row: Row) => (table === "chat_messages" && messages.push({ id: messages.length, created_at: messages.length, ...row }), { error: null }),
    then: (resolve: (value: unknown) => unknown) => {
      const rows = (table === "chat_messages" ? messages : table === "payments" ? [{ user_id: "u", status: "paid", product: "knowdell" }] : []).filter((row) => tests.every((test) => test(row)));
      rows.sort((a, b) => (ascending ? 1 : -1) * (a.created_at - b.created_at));
      return resolve({ data: rows.slice(0, max), count: rows.length, error: null });
    },
  };
  return q;
}
vi.mock("@/lib/supabase/server", () => ({ createSupabaseRouteServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u" } } }) }, from: query }) }));
vi.mock("@/lib/ai/prompts", () => ({ resolvePrompt: async () => ({ template: "system", version: 1 }) }));
const chat = vi.fn(async (_params: { messages: { content: string }[] }) => ({ choices: [{ message: { content: "trả lời" } }] }));
vi.mock("@/lib/openai", () => ({ createChatCompletion: chat }));

it("gửi cho AI 20 tin gần nhất, theo thứ tự, kết thúc bằng tin vừa gửi", async () => {
  vi.stubEnv("OPENAI_API_KEY", "test");
  const { POST } = await import("../src/app/api/chat/route");
  const res = await POST(new NextRequest("https://x.test/api/chat", { method: "POST", body: JSON.stringify({ message: "tin mới", threadId: THREAD }) }));
  expect(res.status).toBe(200);
  const sent = chat.mock.calls[0][0].messages.map((message) => message.content);
  expect(sent).toEqual(["system", ...Array.from({ length: 19 }, (_, i) => `tin ${i + 11}`), "tin mới"]);
});
