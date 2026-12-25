/** Gửi JSON tới API của trang hồ sơ; trả về true nếu lưu được. */
export const post = (url: string, body: unknown = {}) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(
    (res) => res.ok,
    () => false,
  );

export const SAVE_FAILED = "Chưa lưu được. Bạn thử lại sau ít phút nhé.";
