import {
  createInitialPlatformGovernanceConfig,
  type PlatformGovernanceConfig,
} from '../types/platformGovernance';

let cachedConfig: PlatformGovernanceConfig | null = null;

/**
 * Loads Exam Studio feature governance policy from the Nhân Trí backend,
 * falling back deterministically to the built-in default configuration
 * (enabling all 9 teacher authoring & illustration tools).
 */
export async function fetchPlatformGovernanceConfig(): Promise<PlatformGovernanceConfig> {
  if (cachedConfig) return cachedConfig;
  const fallback = createInitialPlatformGovernanceConfig();
  fallback.examStudioFeaturePolicy = {
    freeMaxSavedPrintTemplates: 10,
    features: {
      openInNewTab: { enabledForFree: true, enabledForPro: true },
      geometry3dInsert: { enabledForFree: true, enabledForPro: true },
      graph2dInsert: { enabledForFree: true, enabledForPro: true },
      variationTableAndSketch: { enabledForFree: true, enabledForPro: true },
      meetExamQrInsert: { enabledForFree: true, enabledForPro: true },
      advancedPrintTemplates: { enabledForFree: true, enabledForPro: true },
      answerKeyAndOmrExport: { enabledForFree: true, enabledForPro: true },
      wordAndDriveExport: { enabledForFree: true, enabledForPro: true },
      multiPlatformShare: { enabledForFree: true, enabledForPro: true },
    },
  };
  try {
    const res = await fetch('/api/exam-studio/governance');
    if (res.ok) {
      const data = (await res.json()) as { config?: PlatformGovernanceConfig };
      if (data && data.config) {
        cachedConfig = data.config;
        return data.config;
      }
    }
  } catch {
    // Graceful deterministic fallback for offline / frontend-only mode
  }
  cachedConfig = fallback;
  return fallback;
}
