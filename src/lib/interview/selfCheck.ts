/** Khách tự chấm tác phong khi xem lại video. AI không xem hình nên không chấm phần này. */
export type SelfCheckKey = "eyes" | "posture" | "pace";
export type SelfCheck = Partial<Record<SelfCheckKey, number>>;

type Question = {
  key: SelfCheckKey;
  ask: string;
  label: string;
  /** Lựa chọn đầu tiên là tốt nhất */
  options: string[];
  fix: { title: string; note: string };
};

export const SELF_CHECK: Question[] = [
  { key: "eyes", ask: "Bạn nhìn vào ống kính bao nhiêu?", label: "Nhìn ống kính", options: ["Phần lớn", "Đôi lúc", "Rất ít"], fix: { title: "Nhìn vào ống kính", note: "Lần trước bạn tự chấm là nhìn chưa đủ." } },
  { key: "posture", ask: "Dáng ngồi của bạn thế nào?", label: "Dáng ngồi", options: ["Thẳng, thoải mái", "Hơi lệch hoặc gù"], fix: { title: "Ngồi thẳng, vai thả lỏng", note: "Lần trước bạn tự chấm là hơi lệch hoặc gù." } },
  { key: "pace", ask: "Bạn nói nhanh hay chậm?", label: "Tốc độ nói", options: ["Vừa nghe", "Hơi nhanh", "Hơi chậm"], fix: { title: "Nói với tốc độ vừa nghe", note: "Lần trước bạn tự chấm là nhanh hoặc chậm quá." } },
];

/** Lần này tốt hơn: từ lựa chọn khác chuyển thành lựa chọn đầu, hoặc với ánh mắt thì nhìn nhiều hơn. */
export function improved(key: SelfCheckKey, before?: SelfCheck, after?: SelfCheck): boolean {
  const from = before?.[key];
  const to = after?.[key];
  if (from === undefined || to === undefined) return false;
  return key === "eyes" ? to < from : to === 0 && from !== 0;
}

/** Điều đầu tiên về tác phong cần sửa. */
export const firstFix = (check?: SelfCheck) => SELF_CHECK.find((item) => (check?.[item.key] ?? 0) > 0)?.fix ?? null;
