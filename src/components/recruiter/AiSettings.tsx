"use client";

import { useState } from "react";
import { ApiClientError, testAiKey } from "@/lib/recruiter/ai/client";
import { keyOf, maskKey, modelOf, type AiConfig } from "@/lib/recruiter/ai/config";
import { API_KEY_PATTERN, PROVIDER_IDS, PROVIDERS, type ProviderId } from "@/lib/recruiter/ai/providers";
import { useAiConfig } from "./AiConfigContext";
import { Button, Card, Field, inputClass, useToast } from "./ui";

export default function AiSettings() {
  const { config, update } = useAiConfig();
  const toast = useToast();
  const [draftKey, setDraftKey] = useState("");
  const [test, setTest] = useState<{ state: "idle" | "busy" | "ok" | "error"; message?: string }>({ state: "idle" });
  const savedKey = keyOf(config);
  const provider = PROVIDERS[config.provider];

  const change = (patch: Partial<AiConfig>) => {
    update(patch);
    setTest({ state: "idle" });
  };

  function saveKey() {
    const key = draftKey.trim();
    if (!API_KEY_PATTERN.test(key)) return setTest({ state: "error", message: "API key không đúng dạng. Hãy copy lại đầy đủ." });
    change({ keys: { ...config.keys, [config.provider]: key } });
    setDraftKey("");
    toast("Đã lưu API key trên máy này");
  }

  function removeKey() {
    const keys = { ...config.keys };
    delete keys[config.provider];
    change({ keys });
    toast("Đã xóa API key khỏi máy này");
  }

  async function runTest() {
    setTest({ state: "busy" });
    try {
      await testAiKey(config);
      setTest({ state: "ok", message: "Kết nối thành công." });
    } catch (err) {
      setTest({ state: "error", message: err instanceof ApiClientError ? err.message : "Không kiểm tra được." });
    }
  }

  return (
    <Card title="Trí tuệ nhân tạo (AI)">
      <div className="space-y-3">
        <Field label="Cách dùng AI">
          <select className={inputClass} value={config.mode} onChange={(e) => change({ mode: e.target.value as AiConfig["mode"] })}>
            <option value="copy">Miễn phí: copy prompt → dán vào ChatGPT/Gemini/Claude → dán kết quả lại</option>
            <option value="api">Tự động: dùng API key của bạn (nhà cung cấp tính phí theo lượt)</option>
          </select>
        </Field>

        {config.mode === "api" && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nhà cung cấp">
                <select className={inputClass} value={config.provider}
                  onChange={(e) => { setDraftKey(""); change({ provider: e.target.value as ProviderId }); }}>
                  {PROVIDER_IDS.map((id) => <option key={id} value={id}>{PROVIDERS[id].label}</option>)}
                </select>
              </Field>
              <Field label="Tên model">
                <input className={inputClass} value={config.models[config.provider] ?? provider.defaultModel}
                  onChange={(e) => change({ models: { ...config.models, [config.provider]: e.target.value.trim() } })}
                  onBlur={() => !config.models[config.provider] && change({ models: { ...config.models, [config.provider]: modelOf(config) } })} />
              </Field>
            </div>

            {savedKey ? (
              <div className="flex flex-wrap items-center gap-3 text-sm text-slate-700">
                <span>API key đang dùng: <code className="rounded bg-slate-100 px-2 py-0.5">{maskKey(savedKey)}</code></span>
                <Button size="sm" variant="danger" onClick={removeKey}>Xóa key khỏi máy này</Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-end gap-2">
                <Field label={`API key (lấy tại ${provider.keyPage})`} className="min-w-[16rem] flex-1">
                  <input type="password" autoComplete="off" spellCheck={false} className={inputClass} value={draftKey}
                    onChange={(e) => setDraftKey(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && saveKey()} />
                </Field>
                <Button variant="primary" onClick={saveKey} disabled={!draftKey.trim()}>Lưu key</Button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={runTest} disabled={!savedKey || test.state === "busy"}>
                {test.state === "busy" ? "Đang kiểm tra…" : "Kiểm tra kết nối"}
              </Button>
              {test.message && (
                <span role="status" className={`text-sm ${test.state === "ok" ? "text-emerald-700" : "text-red-700"}`}>{test.message}</span>
              )}
            </div>

            <p className="text-xs text-slate-500">
              API key chỉ lưu trong trình duyệt của máy này, không nằm trong file Excel. Mỗi lần phân tích, key và nội dung CV đi qua máy chủ
              của chúng tôi để chuyển tới nhà cung cấp và không được lưu lại. Nên đặt hạn mức chi tiêu ở trang quản lý của nhà cung cấp, và
              xóa key khi dùng máy chung.
            </p>
          </div>
        )}

        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" className="mt-1" checked={config.maskPII} onChange={(e) => change({ maskPII: e.target.checked })} />
          Che SĐT, email, số CCCD/CMND, ngày sinh trước khi gửi CV cho AI (khuyên dùng)
        </label>
      </div>
    </Card>
  );
}
