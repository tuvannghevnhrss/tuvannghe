/** Nhận 1 file CV, trả nội dung chữ + email, SĐT. Không lưu gì. */
import { CvFileError, extractCvText, validateCvFile } from "@/lib/m3/files";
import { CV_UPLOAD_MAX_BYTES } from "@/lib/recruiter/ai/providers";
import { findContacts } from "@/lib/recruiter/pii";
import { ApiError, invalidInput, recruiterRoute } from "@/lib/recruiter/server/api";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const tooLarge = () => new ApiError(413, "FILE_TOO_LARGE", "File vượt quá 4 MB.");

export const POST = recruiterRoute("extract", async (req) => {
  // chặn sớm, trước khi đọc cả nội dung vào bộ nhớ (cộng dư cho phần bao multipart)
  if (Number(req.headers.get("content-length")) > CV_UPLOAD_MAX_BYTES + 64 * 1024) throw tooLarge();

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw invalidInput("Chưa chọn file CV.");
  if (file.size > CV_UPLOAD_MAX_BYTES) throw tooLarge();

  const buffer = new Uint8Array(await file.arrayBuffer());
  try {
    const text = await extractCvText(buffer, validateCvFile(buffer, file.type));
    return { text, ...findContacts(text) };
  } catch (err) {
    if (!(err instanceof CvFileError)) throw err;
    const hint = err.code === "NO_TEXT" ? " Bạn có thể dán nội dung CV vào ô bên dưới." : "";
    throw new ApiError(422, err.code, err.message + hint);
  }
});
