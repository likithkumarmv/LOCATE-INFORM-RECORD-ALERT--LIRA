/** Extent, survey reconciliation and collateral readiness. Plain arithmetic on what staff typed from the records; no AI. */
export interface Extent { acres: number; guntas: number; annas: number }
export type LandClass = "DRY" | "WET" | "GARDEN";
export type Irrigation = "CANAL_PERENNIAL" | "BOREWELL" | "TANK" | "RAINFED";
export type RoadAccess = "NH" | "SH" | "VILLAGE_TAR" | "CART_TRACK" | "LANDLOCKED";
export type HeirConsensus = "ALL_CONFIRMED" | "UNREACHED" | "DISPUTED" | "DECEASED_UNMUTATED";
export type Registry = "BHOOMI_RTC" | "ESWATHU_GP" | "EAASTHI_URBAN" | "STATE_ROR";
export type SurveyRoute = "NONE" | "MOJINI_SWAVALAMBI_7_10D" | "MOJINI_TATKAL_PHODI" | "AC_SEC_136_3_DURASTI";

/** A.GG.AA: 40 guntas to the acre, 16 annas to the gunta. 1.21.00 is 1.525 acres, never 1.21. */
export const toAcres = (e: Extent) => e.acres + e.guntas / 40 + e.annas / 640;
const round3 = (value: number) => +value.toFixed(3);

export interface SpatialInput {
  rtcGross: Extent; akarbandGross: Extent; kharabAGuntas: number; kharabBGuntas: number; hissaDemarcated: boolean;
  multiOwner: boolean; registry: Registry; eswathuForm?: "FORM_9_11A" | "FORM_11B" | "NA_AGRICULTURAL";
}
export function reconcile(input: SpatialInput) {
  const rtc = toAcres(input.rtcGross), akar = toAcres(input.akarbandGross);
  const legal = Math.min(rtc, akar), mismatch = Math.abs(rtc - akar) / Math.max(akar, 0.001);
  const kharabA = input.kharabAGuntas / 40, kharabB = input.kharabBGuntas / 40;
  const invalidKharab = kharabA + kharabB > legal + 1e-9;
  const durasti = mismatch > 0.02, phodi = !input.hissaDemarcated && input.multiOwner;
  const route: SurveyRoute = durasti ? "AC_SEC_136_3_DURASTI" : phodi ? "MOJINI_SWAVALAMBI_7_10D" : "NONE";
  const flags: string[] = [];
  if (input.registry === "ESWATHU_GP" && input.eswathuForm === "FORM_11B") flags.push("UNAPPROVED_RURAL_B_KHATA_BANK_INELIGIBLE");
  return {
    rtcAcres: round3(rtc), akarbandAcres: round3(akar), legalGrossAcres: round3(legal),
    effectiveProductiveAcres: round3(Math.min(legal, Math.max(0, legal - kharabA - kharabB) + 0.25 * kharabA)), invalidKharab,
    kharabAAcres: round3(kharabA), kharabBAcres: round3(kharabB), extentMismatchPct: round3(mismatch),
    smallPlotSiteRuleTriggered: legal * 40 <= 12.5, requiresDurasti: durasti, requiresPhodiOr11E: phodi, recommendedSurveyRoute: route, flags,
  };
}

export interface PriceInput extends Pick<SpatialInput, "rtcGross" | "akarbandGross" | "kharabAGuntas" | "kharabBGuntas" | "hissaDemarcated"> {
  landClass: LandClass; guidancePerAcreInr: number; localCompRatio: number | null; nComps: number; irrigation: Irrigation; roadAccess: RoadAccess;
  heirsStatus: HeirConsensus; ptclFlag: boolean; existingEncumbranceInr: number; col12CultivatorMismatch: boolean; eswathuForm11B?: boolean; titleDefect?: boolean;
}
const irrigationFactor: Record<Irrigation, number> = { CANAL_PERENNIAL: 1.12, BOREWELL: 1.07, TANK: 1.03, RAINFED: 0.95 };
const roadFactor: Record<RoadAccess, number> = { NH: 1.25, SH: 1.15, VILLAGE_TAR: 1.00, CART_TRACK: 0.90, LANDLOCKED: 0.72 };

/** The engine of the upgrade spec section 4.3. An open dispute blocks every rupee figure. */
export function priceReadiness(input: PriceInput) {
  const rtc = toAcres(input.rtcGross), akar = toAcres(input.akarbandGross);
  const mismatch = Math.abs(rtc - akar) / Math.max(akar, 0.001);
  const kharabA = input.kharabAGuntas / 40;
  const legal = Math.min(rtc, akar);
  const effective = Math.min(legal, Math.max(0, legal - kharabA - input.kharabBGuntas / 40) + 0.25 * kharabA);
  const floor = effective * input.guidancePerAcreInr;
  const irr = irrigationFactor[input.irrigation], road = roadFactor[input.roadAccess];
  const ratio = input.localCompRatio;
  const raw = ratio !== null && input.nComps >= 3 ? floor * Math.min(ratio, 1.5) * (irr * 0.5 + 0.5) * (road * 0.5 + 0.5)
    : ratio !== null && input.nComps >= 1 ? floor * (1 + 0.5 * (Math.min(ratio, 1.4) - 1)) * irr * road
    : floor * irr * road;
  const base = { rtcAcres: round3(rtc), akarbandAcres: round3(akar), effectiveAcres: round3(effective), guidanceFloorInr: Math.round(floor) };
  if (input.heirsStatus === "DISPUTED" || input.titleDefect) return {
    ...base, hardBlock: true, blockReason: input.titleDefect ? "A title defect is recorded: price and lending figures are blocked." : "Active heir dispute or hold: price and collateral output BLOCKED per LiRA safety rule.",
    haircuts: {} as Record<string, number>, totalHaircutPct: 0, distressLowInr: null, realizableMidInr: null, adjustedHighInr: null,
    netRealizableEquityInr: null, bankableLtv: 0, safeLoanCeilingInr: 0, confidenceScore: 70, confidenceBand: "MEDIUM" as const,
    lenderVerdict: "NOT COLLATERAL-READY (Fix mutation/heir consent first)",
    creditRailRecommendations: ["BLOCKED: Resolve the pending heir objection through DLSA or a civil court before any sale, partition or credit application."],
  };
  const haircuts: Record<string, number> = {};
  if (input.heirsStatus === "UNREACHED") haircuts.unreached_coheir = 0.35;
  else if (input.heirsStatus === "DECEASED_UNMUTATED") haircuts.unmutated_deceased_khatedar = 0.25;
  if (mismatch > 0.02) haircuts.akarband_rtc_mismatch_durasti = 0.15;
  if (!input.hissaDemarcated) haircuts.undivided_hissa_no_podi = 0.20;
  if (input.ptclFlag) haircuts.ptcl_grant_alienation_bar = 0.40;
  if (input.col12CultivatorMismatch) haircuts.col12_tenancy_possession_risk = 0.20;
  if (input.eswathuForm11B) haircuts.eswathu_form_11b_unapproved = 0.35;
  // Each deduction applies to what the earlier ones left, so overlapping defects never stack past the value itself.
  const haircut = Math.min(0.75, 1 - Object.values(haircuts).reduce((left, part) => left * (1 - part), 1));
  const high = raw * (1 - haircut), mid = high * 0.85, low = high * 0.70;
  const equity = Math.max(0, mid - input.existingEncumbranceInr);
  let ltv: number, verdict: string;
  const rails: string[] = [];
  if (input.heirsStatus === "UNREACHED" || input.heirsStatus === "DECEASED_UNMUTATED" || input.eswathuForm11B) {
    ltv = 0;
    verdict = "NOT COLLATERAL-READY (Fix mutation/heir consent first)";
    rails.push("Complete the Pouthi Khata mutation and reach all heirs; ask the bank about collateral-free KCC up to Rs 2 lakh once the cultivator RTC and e-KYC are updated.");
  } else if (input.ptclFlag) {
    ltv = 0.40;
    verdict = "RESTRICTED: granted land, an advocate must confirm the lender under PTCL Sec. 7";
    rails.push("Ask a PACS, DCC Bank, Gramin Bank or your bank whether the PTCL Sec. 7 exemption covers them, and take the answer to an advocate.");
  } else if (mismatch > 0.02 || !input.hissaDemarcated) {
    ltv = 0.45;
    verdict = "CONDITIONAL: Needs Podi/11E or AC Durasti before a formal mortgage";
    rails.push("Ask about collateral-free KCC up to Rs 2 lakh now; file Mojini Swavalambi or AC Durasti before a larger bank charge.");
  } else {
    ltv = 0.55;
    verdict = "PAPERS LOOK READY for the bank's own checks (not a loan offer)";
    rails.push("Tier 1: KCC up to Rs 2 lakh without collateral.", "Tier 2: KACOMP Act 1974 Form 3 declaration through E-Saala/FRUITS.",
      "Tier 3: Rural LAP if residential or e-Swathu Form 9 + 11A property.");
  }
  let confidence = 90;
  if (input.nComps === 0) confidence -= 25; else if (input.nComps < 3) confidence -= 12;
  if (mismatch > 0.02) confidence -= 15;
  if (!input.hissaDemarcated) confidence -= 12;
  if (input.heirsStatus !== "ALL_CONFIRMED") confidence -= 20;
  if (input.ptclFlag) confidence -= 10;
  if (input.col12CultivatorMismatch) confidence -= 10;
  if (input.kharabBGuntas > 0 && rtc > akar) confidence -= 8;
  confidence = Math.max(15, Math.min(95, confidence));
  return {
    ...base, hardBlock: false, blockReason: null, haircuts, totalHaircutPct: +(haircut * 100).toFixed(1),
    distressLowInr: Math.round(low), realizableMidInr: Math.round(mid), adjustedHighInr: Math.round(high), netRealizableEquityInr: Math.round(equity),
    bankableLtv: ltv, safeLoanCeilingInr: Math.round(equity * ltv), confidenceScore: confidence,
    confidenceBand: confidence >= 75 ? "HIGH" as const : confidence >= 50 ? "MEDIUM" as const : "LOW" as const,
    lenderVerdict: verdict, creditRailRecommendations: rails,
  };
}
export type PriceResult = ReturnType<typeof priceReadiness>;

/** Indicative per-share buyout bands and the fixed family duties as given in the upgrade spec. Verify on Kaveri before use. */
export function buyout(result: PriceResult, shares: number) {
  if (result.hardBlock || shares < 2) return null;
  const per = (value: number | null) => value === null ? 0 : Math.round(value / shares);
  return {
    shares, bandPerShareInr: [per(result.distressLowInr), per(result.realizableMidInr), per(result.adjustedHighInr)] as [number, number, number],
    partitionDeed: { article: "39", stampDutyInr: 1000 * shares, registrationInr: 200 * shares },
    familyReleaseDeed: { article: "45(b)(iii)", stampDutyInr: 1000, registrationInr: 1000 },
    note: "Verify exact challan and cess on Kaveri 2.0 before booking a sub-registrar slot.",
  };
}
