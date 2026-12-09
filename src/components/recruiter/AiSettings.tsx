"use client";

import { useState } from "react";
import { ApiClientError, testAiKey } from "@/lib/recruiter/ai/client";
import { keyOf, maskKey, modelOf, type AiConfig } from "@/lib/recruiter/ai/config";
import { API_KEY_PATTERN, MODEL_PATTERN, PROVIDER_IDS, PROVIDERS, type ProviderId } from "@/lib/recruiter/ai/providers";
import { useAiConfig } from "./AiConfigContext";
import { Button, Card, Field, inputClass, useToast } from "./ui";

const OTHER = "__other";
const MODEL_SELECT_ID = "ai-model-select";

export default function AiSettings() {
  const { config, update } = useAiConfig();
  const toast = useToast();
  const [draftKey, setDraftKey] = useState("");
  const [test, setTest] = useState<{ state: "idle" | "busy" | "ok" | "error"; message?: string; code?: string }>({ state: "idle" });
  // người dùng chọn "Khác…" và đang gõ tên model
  const [custom, setCustom] = useState<{ provider: ProviderId; text: string } | null>(null);
  const savedKey = keyOf(config);
  const provider = PROVIDERS[config.provider];

  const current = modelOf(config);
  const listed = provider.models.some((m) => m.id === current);
  // model đã lưu nhưng không còn trong danh sách đề xuất thì giữ nguyên và hiện ở mục "Khác"
  const otherMode = !listed || custom?.provider === config.provider;
  const customText = custom?.provider === config.provider ? custom.text : current;
  const customInvalid = otherMode && !MODEL_PATTERN.test(customText.trim());

  const change = (patch: Partial<AiConfig>) => {
    update(patch);
    setTest({ state: "idle" });
  };
  const setModel = (id: string) => change({ models: { ...config.models, [config.provider]: id } });

  function chooseModel(value: string) {
    if (value === OTHER) setCustom({ provider: config.provider, text: current });
    else {
      setCustom(null);
      setModel(value);
    }
  }

  function typeModel(text: string) {
    setCustom({ provider: config.provider, text });
    // tên không hợp lệ thì chưa lưu, để không gửi đi một tên sai định dạng
    if (MODEL_PATTERN.test(text.trim())) setModel(text.trim());
  }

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
      const known = err instanceof ApiClientError;
      setTest({ state: "error", message: known ? err.message : "Không kiểm tra được.", code: known ? err.code : undefined });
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
                  onChange={(e) => { setDraftKey(""); setCustom(null); change({ provider: e.target.value as ProviderId }); }}>
                  {PROVIDER_IDS.map((id) => <option key={id} value={id}>{PROVIDERS[id].label}</option>)}
                </select>
              </Field>
              <Field label="Model">
                <select id={MODEL_SELECT_ID} className={inputClass} value={otherMode ? OTHER : current} onChange={(e) => chooseModel(e.target.value)}>
                  {provider.models.map((m) => <option key={m.id} value={m.id}>{`${m.label} — ${m.hint}`}</option>)}
                  <option value={OTHER}>Khác…</option>
                </select>
              </Field>
            </div>

            {otherMode && (
              <Field label="Tên model (theo tài liệu của nhà cung cấp)">
                <input className={inputClass} value={customText} spellCheck={false} aria-invalid={customInvalid} onChange={(e) => typeModel(e.target.value)} />
                {customInvalid && <span role="alert" className="text-red-700">Chỉ gồm chữ, số và các ký tự . _ : - (chưa lưu).</span>}
              </Field>
            )}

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
              <Button onClick={runTest} disabled={!savedKey || test.state === "busy" || customInvalid}>
                {test.state === "busy" ? "Đang kiểm tra…" : "Kiểm tra kết nối"}
              </Button>
              {test.message && (
                <span role="status" className={`text-sm ${test.state === "ok" ? "text-emerald-700" : "text-red-700"}`}>{test.message}</span>
              )}
              {test.code === "MODEL_NOT_FOUND" && (
                <Button size="sm" onClick={() => document.getElementById(MODEL_SELECT_ID)?.focus()}>Chọn model khác</Button>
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
