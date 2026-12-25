import { createHash } from "node:crypto";
import { HOLLAND_TYPES } from "@/lib/holland";

type StoredChoices = { values?: { value_key?: string }[]; skills?: { skill_key?: string }[]; interests?: { interest_key?: string }[] } | null | undefined;

/** Dấu vết của các lựa chọn đã dùng để gợi ý. Khác đi nghĩa là người dùng đã đổi lựa chọn và nên tạo lại. */
export function choicesBasis(holland: unknown, knowdell: StoredChoices): string {
  const score = (holland ?? {}) as Record<string, unknown>;
  const parts = [
    HOLLAND_TYPES.map((type) => score[type] ?? null),
    (knowdell?.values ?? []).map((item) => item.value_key),
    (knowdell?.skills ?? []).map((item) => item.skill_key).sort(),
    (knowdell?.interests ?? []).map((item) => item.interest_key).sort(),
  ];
  return createHash("sha1").update(JSON.stringify(parts)).digest("hex");
}
