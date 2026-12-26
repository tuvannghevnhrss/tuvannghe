/** Video phỏng vấn thử lưu trên trình duyệt, và phần khách tự chấm. */
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { weakest, toAnswerReview } from "../src/lib/interview/review";
import { firstFix, improved } from "../src/lib/interview/selfCheck";
import { deleteTake, KEPT_SESSIONS, listTakes, saveTake, takesOf, updateTake } from "../src/lib/interview/videos";

const add = (sessionId: string, index = 0) => saveTake({ sessionId, index, seconds: 5, video: new Blob(["v"]) });

describe("video trên máy", () => {
  it("giữ các lần quay theo thứ tự, ghi phần tự chấm và xóa được", async () => {
    const [first, second, other] = [await add("a", 1), await add("a", 1), await add("a", 2)];
    await updateTake(first.id, { check: { eyes: 2 } });
    await deleteTake(other.id);
    const takes = await listTakes("a");
    expect(takesOf(takes, 1).map((take) => take.id)).toEqual([first.id, second.id]);
    expect(takes).toHaveLength(2);
    expect(takes[0].check).toEqual({ eyes: 2 });
  });
  it(`chỉ giữ ${KEPT_SESSIONS} buổi gần nhất, không xóa buổi đang quay`, async () => {
    for (let i = 0; i < KEPT_SESSIONS; i += 1) await add(`b${i}`);
    expect(await listTakes("a")).toHaveLength(0);
    await add("b0", 3);
    expect(await listTakes("b0")).toHaveLength(2);
    expect(await listTakes(`b${KEPT_SESSIONS - 1}`)).toHaveLength(1);
  });
});

describe("tự chấm và câu yếu nhất", () => {
  it("nhận ra điều tốt lên và điều cần sửa trước", () => {
    expect(improved("eyes", { eyes: 2 }, { eyes: 1 })).toBe(true);
    expect(improved("pace", { pace: 1 }, { pace: 2 })).toBe(false);
    expect(improved("posture", undefined, { posture: 0 })).toBe(false);
    expect(firstFix({ eyes: 0, posture: 1 })?.title).toMatch(/Ngồi thẳng/);
    expect(firstFix({ eyes: 0 })).toBeNull();
  });
  it("chọn câu thiếu nhiều ý nhất", () => {
    const of = (...oks: boolean[]) => toAnswerReview("Q", "T", { raw_ai_json: { parts: oks.map((ok) => ({ title: "Ý", ok })) } });
    expect(weakest([of(true, false), of(false, false), of(false, false)])).toBe(1);
    expect(weakest([of(true)])).toBe(-1);
  });
});
