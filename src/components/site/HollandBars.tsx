/** Biểu đồ điểm 6 nhóm Holland; nhóm nổi bật có màu xanh. */
export type HollandBar = { name: string; percent: number; label?: string; top: boolean };

export default function HollandBars({ bars }: { bars: HollandBar[] }) {
  return (
    <ul className="space-y-2.5">
      {bars.map((bar) => (
        <li key={bar.name} className={`grid grid-cols-[96px_1fr_52px] items-center gap-3 sm:grid-cols-[112px_1fr_56px] ${bar.top ? "font-bold" : "font-medium"}`}>
          <span>{bar.name}</span>
          <span className="block h-5">
            <span className={`block h-full min-w-[4px] rounded ${bar.top ? "bg-brand-green" : "bg-[#c9d3ca]"}`} style={{ width: `${bar.percent}%` }} />
          </span>
          <span className="text-right text-[15px]">{bar.label}</span>
        </li>
      ))}
    </ul>
  );
}

const SAMPLE: HollandBar[] = [
  { name: "Xã hội", percent: 92, label: "Cao", top: true },
  { name: "Nghệ thuật", percent: 78, label: "Cao", top: true },
  { name: "Quản lý", percent: 70, label: "Cao", top: true },
  { name: "Nghiên cứu", percent: 48, top: false },
  { name: "Nghiệp vụ", percent: 40, top: false },
  { name: "Kỹ thuật", percent: 26, top: false },
];

export function HollandSample() {
  return (
    <div className="rounded-2xl border border-line bg-white p-5 sm:p-7">
      <p className="text-sm font-semibold text-muted">Kết quả minh họa</p>
      <p className="mb-4 mt-1 text-xl font-bold">Bạn nghiêng về nhóm Xã hội, Nghệ thuật, Quản lý</p>
      <HollandBars bars={SAMPLE} />
      <p className="mt-5">
        <b>Nên tìm hiểu trước:</b> đào tạo, nhân sự, truyền thông.
      </p>
    </div>
  );
}
