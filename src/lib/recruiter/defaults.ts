/** Dữ liệu khởi tạo cho người dùng mới (giống defaultData() của bản HTML). */
import { DEFAULT_PROBATION_DAYS, DEFAULT_RETENTION_MONTHS, DEFAULT_SOURCES } from "./constants";
import { addDays } from "./dates";
import { defaultTemplates, SEED_TIMESTAMP } from "./templates";
import type { Dataset } from "./types";

export function defaultDataset(today: string): Dataset {
  return {
    jobs: [
      {
        id: "VT001",
        title: "Ví dụ: Nhân viên kinh doanh",
        department: "Kinh doanh",
        headcount: 3,
        deadline: addDays(today, 45),
        openedAt: today,
        status: "Đang tuyển",
        interviewCriteria: [],
        description: "Tìm kiếm và chăm sóc khách hàng doanh nghiệp; tư vấn sản phẩm; đạt chỉ tiêu doanh số tháng.",
        requirements:
          "BẮT BUỘC:\n- Tốt nghiệp Cao đẳng trở lên\n- Tối thiểu 1 năm kinh nghiệm bán hàng B2B\n- Kỹ năng giao tiếp, đàm phán tốt\nƯU TIÊN:\n- Đã làm trong ngành phần mềm/dịch vụ\n- Có tệp khách hàng sẵn",
        hidden: false,
        updatedAt: SEED_TIMESTAMP,
      },
    ],
    candidates: [],
    activities: [],
    templates: defaultTemplates(),
    tasks: [],
    interviews: [],
    sourceCosts: [],
    settings: {
      companyName: "Công ty ABC",
      contactPhone: "",
      contactEmail: "",
      defaultPlace: "",
      sources: [...DEFAULT_SOURCES],
      staff: [],
      currentUserName: "",
      saveCvText: true,
      probationDays: DEFAULT_PROBATION_DAYS,
      retentionMonths: DEFAULT_RETENTION_MONTHS,
      offerLetterTemplate: "",
      signerName: "",
      signerTitle: "",
      logoDataUrl: "",
      importMappings: {},
    },
  };
}
