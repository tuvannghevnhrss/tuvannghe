/**
 * Cấu hình AI của người dùng, lưu trong localStorage theo user id.
 * API key không bao giờ vào IndexedDB hay file Excel. Mỗi nhà cung cấp một key riêng
 * để key của hãng này không bị gửi nhầm sang hãng khác.
 */
import { PROVIDER_IDS, PROVIDERS, type ProviderId } from "./providers";

export type AiConfig = {
  mode: "copy" | "api";
  provider: ProviderId;
  models: Partial<Record<ProviderId, string>>;
  keys: Partial<Record<ProviderId, string>>;
  maskPII: boolean;
};

export const DEFAULT_AI_CONFIG: AiConfig = { mode: "copy", provider: "anthropic", models: {}, keys: {}, maskPII: true };

export const aiConfigKey = (userId: string) => `tvn-recruiter-ai-${userId}`;

export const modelOf = (config: AiConfig) => config.models[config.provider]?.trim() || PROVIDERS[config.provider].defaultModel;
export const keyOf = (config: AiConfig) => config.keys[config.provider] ?? "";
export const maskKey = (key: string) => (key ? `••••${key.slice(-4)}` : "");

export function parseAiConfig(raw: string | null): AiConfig {
  try {
    const saved = JSON.parse(raw ?? "{}") as Partial<AiConfig>;
    return {
      mode: saved.mode === "api" ? "api" : "copy",
      provider: PROVIDER_IDS.find((p) => p === saved.provider) ?? DEFAULT_AI_CONFIG.provider,
      models: { ...saved.models },
      keys: { ...saved.keys },
      maskPII: saved.maskPII !== false,
    };
  } catch {
    return { ...DEFAULT_AI_CONFIG };
  }
}
