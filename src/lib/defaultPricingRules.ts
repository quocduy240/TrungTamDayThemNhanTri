import type { PricingRulesConfig } from '../types.ts';

export const DEFAULT_PRICING_RULES: PricingRulesConfig = {
  boardingFee: 950000,
  shuttleFee: 450000,
  annualDiscountPct: 10,
  sibling2Pct: 5,
  sibling3Pct: 10,
  sibling4Pct: 15,
  maxGroupSize: 7,
};
