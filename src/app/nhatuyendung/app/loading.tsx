/** Hiện ngay khi bấm chuyển trang, trong lúc chờ trang mới. */
export default function Loading() {
  return (
    <p role="status" className="px-1 py-6 text-sm text-slate-500">
      Đang mở trang…
    </p>
  );
}
