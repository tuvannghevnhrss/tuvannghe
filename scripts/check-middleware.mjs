/**
 * Chạy sau `next build` (postbuild): chắc chắn middleware THẬT SỰ được nạp.
 *
 * Lý do: dự án dùng `src/app`, nên Next.js chỉ nạp `src/middleware.ts`. Một `middleware.ts` đặt ở thư mục gốc bị bỏ qua
 * mà không báo lỗi, khiến mọi kiểm tra truy cập trong middleware âm thầm không chạy. Dấu hiệu duy nhất là
 * `.next/server/middleware-manifest.json` có `"middleware": {}` (trống).
 *
 * Thoát mã khác 0 nếu middleware trống hoặc không phủ đường dẫn gốc. Nếu Next đổi định dạng file này,
 * script báo rõ để cập nhật thay vì lặng lẽ cho qua.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const manifestPath = join(root, ".next", "server", "middleware-manifest.json");

const fail = (message) => {
  console.error(`\n✖ check-middleware: ${message}\n`);
  process.exit(1);
};

if (!existsSync(manifestPath)) fail(`không thấy ${manifestPath}. Hãy chạy sau \`next build\`; hoặc Next.js đã đổi nơi lưu manifest, cần cập nhật script này.`);

let manifest;
try {
  manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
} catch {
  fail("không đọc được middleware-manifest.json (sai định dạng JSON).");
}

if (!manifest || typeof manifest !== "object" || !("middleware" in manifest)) {
  fail('middleware-manifest.json không có khóa "middleware": định dạng của Next.js có thể đã đổi, cần cập nhật script này.');
}

const entries = Object.entries(manifest.middleware ?? {});
if (entries.length === 0) {
  fail(
    'middleware KHÔNG được nạp ("middleware" trống). Với thư mục `src/app`, file phải là `src/middleware.ts` ' +
      "(không phải `middleware.ts` ở thư mục gốc).",
  );
}

// phải có một mục phủ trang chủ để chắc matcher không bị cấu hình thu hẹp nhầm
const covers = (entry, path) =>
  (entry.matchers ?? []).some((m) => {
    try {
      return new RegExp(m.regexp).test(path);
    } catch {
      return false;
    }
  });

if (!entries.some(([, entry]) => covers(entry, "/knowdell/skills") && covers(entry, "/admin") && covers(entry, "/api/chat"))) {
  fail("middleware được nạp nhưng matcher không phủ /knowdell/skills, /admin hoặc /api/chat. Kiểm tra `config.matcher` trong src/middleware.ts.");
}
if (entries.some(([, entry]) => covers(entry, "/api/payments/webhook") || covers(entry, "/api/supabase-ping"))) {
  fail("matcher đang phủ /api/payments/webhook hoặc /api/supabase-ping: hai API do bên ngoài gọi phải được loại khỏi middleware.");
}

console.log(`✔ check-middleware: middleware đã được nạp (${entries.map(([key]) => key).join(", ")}).`);
