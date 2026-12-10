import { describe, expect, it } from "vitest";
import { mergeDatasets } from "../../src/lib/recruiter/merge";
import { defaultTemplates } from "../../src/lib/recruiter/templates";
import { candidate, dataset, moved } from "./fixtures";

const OLD = "2026-11-01 08:00:00";
const NEW = "2026-11-02 08:00:00";

describe("mergeDatasets", () => {
  it("bản ghi mới hơn thắng, ở cả hai chiều; bằng nhau thì lấy bản trên máy", () => {
    const file = dataset({
      candidates: [
        candidate("1", { fullName: "file mới", updatedAt: NEW }),
        candidate("2", { fullName: "file cũ", updatedAt: OLD }),
        candidate("3", { fullName: "file", updatedAt: OLD }),
        candidate("4", { fullName: "chỉ có trong file" }),
      ],
    });
    const local = dataset({
      candidates: [
        candidate("1", { fullName: "máy cũ", updatedAt: OLD }),
        candidate("2", { fullName: "máy mới", updatedAt: NEW }),
        candidate("3", { fullName: "máy", updatedAt: OLD }),
        candidate("5", { fullName: "chỉ có trên máy" }),
      ],
    });
    const names = Object.fromEntries(mergeDatasets(file, local).candidates.map((c) => [c.id, c.fullName]));
    expect(names).toEqual({
      "1": "file mới",
      "2": "máy mới",
      "3": "máy",
      "4": "chỉ có trong file",
      "5": "chỉ có trên máy",
    });
  });

  it("hợp nhất nhật ký không trùng và sắp theo thời gian", () => {
    const shared = moved("1", "Đạt sàng lọc", "2026-11-02");
    const merged = mergeDatasets(
      dataset({ activities: [shared, moved("1", "Đã PV", "2026-11-05")] }),
      dataset({ activities: [shared, moved("1", "Hẹn PV", "2026-11-03")] }),
    );
    expect(merged.activities.map((a) => a.toStatus)).toEqual(["Đạt sàng lọc", "Hẹn PV", "Đã PV"]);
  });

  it("xóa mềm mới hơn không bị bản cũ làm sống lại", () => {
    const merged = mergeDatasets(
      dataset({ candidates: [candidate("1", { updatedAt: OLD })] }),
      dataset({ candidates: [candidate("1", { hidden: true, updatedAt: NEW })] }),
    );
    expect(merged.candidates).toHaveLength(1);
    expect(merged.candidates[0].hidden).toBe(true);
  });

  it("cài đặt lấy từ file trừ khi máy đã sửa; 'Tôi là' luôn của máy", () => {
    const file = dataset();
    file.settings = { ...file.settings, companyName: "File", currentUserName: "" };
    const local = dataset();
    local.settings = { ...local.settings, companyName: "Máy", currentUserName: "Lan" };

    expect(mergeDatasets(file, local).settings).toMatchObject({ companyName: "File", currentUserName: "Lan" });
    expect(mergeDatasets(file, local, { preferLocalSettings: true }).settings.companyName).toBe("Máy");
  });

  it("mẫu mặc định chưa sửa không đè mẫu đã sửa và không bị nhân đôi", () => {
    const edited = defaultTemplates();
    edited[0] = { ...edited[0], body: "Đã sửa", updatedAt: NEW };
    const merged = mergeDatasets(dataset({ templates: edited }), dataset({ templates: defaultTemplates() }));
    expect(merged.templates).toHaveLength(11);
    expect(merged.templates[0].body).toBe("Đã sửa");
  });
});
