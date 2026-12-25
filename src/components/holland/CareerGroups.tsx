import { Ticks } from "@/components/site/ui";
import { HOLLAND_NAMES } from "@/lib/holland";
import { HOLLAND_MAP, type HollandType } from "@/lib/hollandDescriptions";

/** Một việc nhỏ làm được trong tuần, theo nhóm đứng đầu. */
export const TRY_THIS_WEEK: Record<HollandType, string> = {
  R: "Xin theo dõi một buổi làm việc ở xưởng, công trình hoặc nơi sửa chữa gần bạn, rồi ghi lại việc nào bạn muốn tự tay làm.",
  I: "Chọn một câu hỏi bạn thật sự tò mò, dành hai giờ tìm số liệu và viết câu trả lời dài nửa trang.",
  A: "Làm một sản phẩm nhỏ như poster, đoạn video hoặc bài viết, rồi gửi cho ba người xem và hỏi họ nhớ nhất điều gì.",
  S: "Kèm một người em hoặc bạn học trong một giờ, hoặc đăng ký một buổi tình nguyện. Để ý xem bạn thấy có thêm năng lượng hay thấy mệt.",
  E: "Nhận tổ chức một việc nhỏ có mục tiêu rõ, ví dụ bán thử một món hàng hoặc rủ năm người tham gia một hoạt động.",
  C: "Lập bảng theo dõi chi tiêu hoặc lịch học trong một tuần, rồi xem bạn có thích việc giữ mọi thứ ngăn nắp không.",
};

export const TRY_WHEN_UNCLEAR =
  "Chọn ba việc khác hẳn nhau, ví dụ sửa một món đồ, dạy một người em và viết một bài ngắn. Làm mỗi việc một giờ rồi ghi lại việc nào bạn muốn làm tiếp.";

/** Các nghề nên tìm hiểu trong tối đa ba nhóm đứng đầu. */
export default function CareerGroups({ top }: { top: HollandType[] }) {
  return (
    <>
      <div className="mt-7 grid gap-8 md:grid-cols-3">
        {top.slice(0, 3).map((type) => (
          <div key={type} className="border-t-4 border-brand-green pt-5">
            <h3 className="text-xl font-bold">Nhóm {HOLLAND_NAMES[type]}</h3>
            <p className="mb-4 mt-1.5 text-muted">{HOLLAND_MAP[type].intro.replace(/^Nhóm [^:]*:\s*/, "")}</p>
            <Ticks items={HOLLAND_MAP[type].careers} />
          </div>
        ))}
      </div>
      {top.length > 3 && (
        <p className="mt-7">
          Các nhóm bằng điểm còn lại: <b>{top.slice(3).map((type) => HOLLAND_NAMES[type]).join(", ")}</b>.
        </p>
      )}
    </>
  );
}
