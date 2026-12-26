import { fallbackExperienceLevels, fallbackRoles } from "@/app/api/interview/_lib/data";
import type { Choice } from "@/lib/interview/storage";

export const fieldClass =
  "mt-2 block w-full rounded-xl border-2 border-line bg-white px-4 text-base font-medium focus:border-brand-navy focus:outline-none";

/** Vị trí ứng tuyển và cấp bậc, dùng chung cho cả ba cách luyện. */
export default function ChoiceFields({ value, onChange }: { value: Choice; onChange: (value: Choice) => void }) {
  return (
    <>
      <label className="mt-6 block font-bold">
        Vị trí ứng tuyển
        <select className={`${fieldClass} h-[54px]`} value={value.roleId} onChange={(event) => onChange({ ...value, roleId: Number(event.target.value) })}>
          {fallbackRoles.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <label className="mt-6 block font-bold">
        Cấp bậc
        <select className={`${fieldClass} h-[54px]`} value={value.experienceId} onChange={(event) => onChange({ ...value, experienceId: Number(event.target.value) })}>
          {fallbackExperienceLevels.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
