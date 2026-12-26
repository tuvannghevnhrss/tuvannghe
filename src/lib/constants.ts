/*  src/lib/constants.ts
    ───────────────────────────────────────────────────────── */

/** Định danh dịch vụ */
export const SERVICE = {
  MBTI               : "mbti",
  HOLLAND            : "holland",
  KNOWDELL           : "knowdell",
  COMBO              : "combo",
  INTERVIEW_STARTER  : "interview_starter",
  INTERVIEW_PRO      : "interview_pro",
  INTERVIEW_PREMIUM  : "interview_premium",
} as const;

export type ServiceKey = (typeof SERVICE)[keyof typeof SERVICE];

/** Giá NIÊM YẾT (đồng) – KHÔNG trừ khuyến mãi */
export const PRICES: Record<ServiceKey, number> = {
  mbti              : 0,
  holland           : 0,        // miễn phí, không cần thanh toán
  knowdell          : 90_000,   // trọn bộ hướng nghiệp
  combo             : 90_000,
  interview_starter : 89_000,
  interview_pro     : 199_000,
  interview_premium : 379_000,
};

/** Trạng thái thanh toán (luôn chữ thường để khớp DB) */
export const STATUS = {
  PAID    : "paid",
  PENDING : "pending",
} as const;

/** Chi tiết gói Interview — dùng cho pricing page và access control */
export type InterviewPackageMeta = {
  id            : ServiceKey;
  name          : string;
  tagline       : string;
  price         : number;       // giá bán
  originalPrice : number;       // giá gốc (gạch ngang)
  duration      : number;       // ngày
  popular       : boolean;
  color         : "slate" | "emerald" | "teal";
  limits: {
    module1     : number | "unlimited";
    module2     : number | "unlimited";
    module3     : number | "unlimited";
    assessments : string;
  };
  features      : string[];
};

export const INTERVIEW_PACKAGES: InterviewPackageMeta[] = [
  {
    id           : "interview_starter",
    name         : "Khởi động",
    tagline      : "Dễ bắt đầu",
    price        : 89_000,
    originalPrice: 149_000,
    duration     : 14,
    popular      : false,
    color        : "slate",
    limits: {
      module1    : 6,
      module2    : 2,
      module3    : 0,
      assessments: "Không có",
    },
    features: [
      "6 buổi luyện từng câu",
      "2 buổi phỏng vấn thử với AI",
    ],
  },
  {
    id           : "interview_pro",
    name         : "Luyện tập",
    tagline      : "Gói chủ lực",
    price        : 199_000,
    originalPrice: 299_000,
    duration     : 30,
    popular      : true,
    color        : "emerald",
    limits: {
      module1    : 20,
      module2    : 8,
      module3    : 1,
      assessments: "Trọn bộ",
    },
    features: [
      "20 buổi luyện từng câu",
      "8 buổi phỏng vấn thử với AI",
      "1 buổi phỏng vấn như thật, mỗi buổi tối đa 15 phút",
      "Cá nhân hóa câu hỏi theo JD & CV",
      "Trọn bộ hướng nghiệp",
      "AI feedback chi tiết sau mỗi buổi",
    ],
  },
  {
    id           : "interview_premium",
    name         : "Tăng tốc",
    tagline      : "Luyện cường độ cao",
    price        : 379_000,
    originalPrice: 549_000,
    duration     : 60,
    popular      : false,
    color        : "teal",
    limits: {
      module1    : 40,
      module2    : 20,
      module3    : 3,
      assessments: "Trọn bộ",
    },
    features: [
      "40 buổi luyện từng câu",
      "20 buổi phỏng vấn thử với AI",
      "3 buổi phỏng vấn như thật, mỗi buổi tối đa 15 phút",
      "Trọn bộ hướng nghiệp",
      "Cá nhân hóa sâu theo vị trí ứng tuyển",
      "Báo cáo tiến bộ theo thời gian",
      "Ưu tiên hỗ trợ qua Zalo / email",
    ],
  },
];

/** Tên ba cách luyện phỏng vấn hiển thị cho người dùng (mã nội bộ vẫn là module 1, 2, 3). */
export const MODULE_NAMES = {
  "module-1": "Luyện từng câu",
  "module-2": "Phỏng vấn thử với AI",
  "module-3": "Phỏng vấn như thật",
} as const;
