"use client";

import AiSettings from "@/components/recruiter/AiSettings";
import CompanySettings from "@/components/recruiter/CompanySettings";
import CostSettings from "@/components/recruiter/CostSettings";
import DataSettings from "@/components/recruiter/DataSettings";
import OfferSettings from "@/components/recruiter/OfferSettings";
import PrivacySettings from "@/components/recruiter/PrivacySettings";
import TemplateSettings from "@/components/recruiter/TemplateSettings";
import { useRecruiterData } from "@/lib/recruiter/store/useRecruiter";

export default function RecruiterSettingsPage() {
  const { data } = useRecruiterData();
  if (!data) return <p className="text-sm text-slate-500">Đang tải…</p>;

  return (
    <>
      {/* key: sau khi nhập file, biểu mẫu lấy lại giá trị mới */}
      <CompanySettings key={JSON.stringify(data.settings)} settings={data.settings} />
      <div id="ai">
        <AiSettings />
      </div>
      <TemplateSettings templates={data.templates} />
      <OfferSettings key={`${data.settings.offerLetterTemplate}|${data.settings.signerName}|${data.settings.signerTitle}`} settings={data.settings} />
      <CostSettings data={data} />
      <PrivacySettings />
      <DataSettings />
    </>
  );
}
