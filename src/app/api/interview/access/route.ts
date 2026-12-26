import { NextResponse } from "next/server";
import { requireInterviewUser } from "../_lib/auth";
import { getInterviewAccess } from "../_lib/access";
import { trialLeft } from "../_lib/trial";

export async function GET() {
  try {
    const user = await requireInterviewUser();
    const [access, trial] = await Promise.all([
      getInterviewAccess(user.id),
      // Chưa đọc được số lượt thử thì trang không hiện con số, còn lại vẫn dùng được
      trialLeft(user.id).catch((error) => {
        console.error("trial count unavailable:", error);
        return null;
      }),
    ]);
    return NextResponse.json({ ...access, trialLeft: trial });
  } catch {
    return NextResponse.json(
      {
        package: null,
        packageName: null,
        limits: { module1: 0, module2: 0, module3: 0 },
        used: { module1: 0, module2: 0, module3: 0 },
        remaining: { module1: 0, module2: 0, module3: 0 },
      },
      { status: 401 }
    );
  }
}
