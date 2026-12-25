/** Đổi lỗi của Supabase/OAuth sang tiếng Việt dễ hiểu. Mẫu khớp đầu tiên được dùng. */
const MESSAGES: [RegExp, string][] = [
  [/email not confirmed/, "Email chưa được xác nhận. Bạn mở thư xác nhận trong hộp thư, kể cả mục Spam, rồi bấm vào liên kết."],
  [/invalid login credentials/, "Email hoặc mật khẩu không đúng."],
  [/already registered|already exists/, "Email này đã có tài khoản. Bạn hãy đăng nhập hoặc chọn “Quên mật khẩu”."],
  [/rate limit|too many requests|for security purposes/, "Bạn vừa yêu cầu quá nhiều lần. Hãy chờ vài phút rồi thử lại."],
  [/not authorized|error sending/, "Hệ thống chưa gửi được email tới địa chỉ này. Bạn thử đăng nhập bằng Google, hoặc nhắn Zalo 0919 122 225 để được giúp."],
  [/password should|weak password|password is too/, "Mật khẩu chưa đủ mạnh. Bạn thử mật khẩu dài hơn, có cả chữ và số."],
  [/invalid format|validate email|email address .* is invalid/, "Địa chỉ email chưa đúng."],
  [/provider is not enabled|unsupported provider/, "Cách đăng nhập này chưa được bật. Bạn thử cách khác nhé."],
  [/redirect.*not allowed/, "Địa chỉ chuyển hướng chưa được cho phép. Bạn báo giúp quản trị viên nhé."],
  [/code verifier|expired|invalid flow state/, "Liên kết đã hết hạn hoặc được mở trên trình duyệt khác. Bạn thử đăng nhập, hoặc yêu cầu gửi lại email."],
  [/failed to fetch|network/, "Không kết nối được. Bạn kiểm tra mạng rồi thử lại."],
];

export function translateAuthError(raw: string): string {
  const text = raw.toLowerCase();
  return MESSAGES.find(([pattern]) => pattern.test(text))?.[1] ?? `Đã có lỗi xảy ra: ${raw}`;
}
