import type { ProposalResult } from "../types/personalization";
import type { ValidationContext } from "../types/validation";
import type { Settings, Workspace } from "../types/workspace";

import { buildProposalFromNext, failure } from "./proposal-from-next";
import {
  isDensity,
  normalizeAccentColor,
  type Density,
} from "./settings-validation";

export interface ManualSettings {
  accentColor?: string;
  density?: Density;
  locale?: string;
}

export interface ManualSettingsInput {
  current: Workspace;
  settings: ManualSettings;
  context: ValidationContext;
  instanceId?: string;
  now?: string;
}

/**
 * Manual configuration produces the same proposal shape as the AI editor.
 * This round it only touches settings (theme/density/locale).
 */
export function buildManualProposal(
  input: ManualSettingsInput,
): ProposalResult {
  const { settings } = input;
  const nextSettings: Settings = { ...input.current.settings };
  const parts: string[] = [];

  if (settings.accentColor !== undefined) {
    const accentColor = normalizeAccentColor(settings.accentColor);
    if (!accentColor) {
      return failure(
        "invalid-settings",
        `主题色必须是 #rgb 或 #rrggbb,收到 ${settings.accentColor}`,
      );
    }
    nextSettings.accentColor = accentColor;
    parts.push(`主题色 → ${accentColor}`);
  }

  if (settings.density !== undefined) {
    if (!isDensity(settings.density)) {
      return failure(
        "invalid-settings",
        `密度只能是 compact 或 comfortable,收到 ${String(settings.density)}`,
      );
    }
    nextSettings.density = settings.density;
    parts.push(`密度 → ${settings.density}`);
  }

  if (settings.locale !== undefined) {
    const locale = settings.locale.trim();
    if (locale.length < 2 || locale.length > 20) {
      return failure("invalid-settings", "locale 长度必须在 2–20 之间");
    }
    nextSettings.locale = locale;
    parts.push(`语言 → ${locale}`);
  }

  if (parts.length === 0) {
    return failure("invalid-settings", "至少需要修改一项设置");
  }

  const next: Workspace = structuredClone(input.current);
  next.settings = nextSettings;
  const summary = parts.join("、");

  return buildProposalFromNext({
    current: input.current,
    next,
    source: "manual",
    intent: `手动配置:${summary}`,
    context: input.context,
    summary,
    instanceId: input.instanceId,
    now: input.now,
  });
}
