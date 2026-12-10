import type { Field, Goal, SourceKind } from "../packages/contracts/model.js";

export const textRecords = [
  ["RTC with explicit labels", "PARCEL", "EXTENT", "42/2A", "1 acre 20 guntas"],
  ["Survey number and decimal area", "SURVEY NUMBER", "EXTENT", "56/1B", "2.125 acres"],
  ["Dotted survey abbreviation", "Survey No.", "Extent", "72/3", "40 guntas"],
  ["Undotted survey abbreviation", "Survey No", "Extent", "81/4C", "43560 sq ft"],
  ["Lowercase field labels", "parcel", "extent", "19/3", "0.75 acre"],
  ["Two-level subdivision", "PARCEL", "EXTENT", "43/2/1A", "12 guntas"],
  ["Short survey abbreviation", "Sy. No.", "Extent", "65/2A", "1 acre"],
  ["Explicit land extent label", "Survey No.", "Land Extent", "131/8", "1 acre 5 guntas"],
  ["Multiple spaces in label", "SURVEY   NUMBER", "EXTENT", "99/1", "1 acre"],
  ["Letter suffix with printed space", "PARCEL", "EXTENT", "34/7 B", "1 acre"],
  ["Multiple records PDF page markers", "PARCEL", "EXTENT", "122/4", "32 guntas"],
  ["Survey record field layout", "Survey Number", "Extent", "53/6D", "2 acres 8 guntas"],
] as const;

export const imageRecords = [
  ["Clean JPEG", "jpeg", 1120, 88, false],
  ["Faded JPEG", "jpeg", 1120, 55, true],
  ["Downscaled JPEG", "jpeg", 850, 80, false],
  ["Heavily compressed JPEG", "jpeg", 1000, 25, false],
  ["Grayscale PNG", "png", 1120, 90, false],
  ["Smaller faded PNG", "png", 750, 90, true],
  ["Upscaled photograph", "jpeg", 1500, 70, false],
  ["Faded low quality print", "jpeg", 950, 35, true],
  ["Small print still legible", "png", 640, 90, false],
  ["Color document recompressed", "jpeg", 1300, 45, true],
] as const;

export const readings: ReadonlyArray<readonly [name: string, field: Field, a: string, b: string, finding: string | null]> = [
  ["Suffix is significant", "PARCEL", "42/2", "42/2A", "PARCEL_MISMATCH"],
  ["Case-insensitive suffix", "PARCEL", "42/2a", "42/2A", null],
  ["Kannada digits and suffix", "PARCEL", "೪೨/೨A", "42/2A", null],
  ["Two subdivisions remain distinct", "PARCEL", "42/2/1", "42/2/2", "PARCEL_MISMATCH"],
  ["Missing segment remains unresolved", "PARCEL", "42//2", "42/2", "PARCEL_UNRESOLVED"],
  ["Reviewed letter O is distinct from digit zero", "PARCEL", "4O/2", "40/2", "PARCEL_MISMATCH"],
  ["Printed spaces around slash", "PARCEL", "42 / 2A", "42/2A", null],
  ["Printed space before a real suffix", "PARCEL", "42/2 A", "42/2", "PARCEL_MISMATCH"],
  ["Spaces do not merge individual digits", "PARCEL", "4 2/2", "42/2", "PARCEL_UNRESOLVED"],
  ["Unicode full width slash", "PARCEL", "42／2A", "42/2A", null],
  ["Exact acre and gunta equivalence", "EXTENT", "1 acre 20 guntas", "1.5 acre", null],
  ["One gunta difference", "EXTENT", "1 acre 19 guntas", "1.5 acre", "EXTENT_MISMATCH"],
  ["Kannada compound area", "EXTENT", "೧ ಎಕರೆ ೨೦ ಗುಂಟೆ", "60 guntas", null],
  ["Square foot conversion", "EXTENT", "43560 sq ft", "1 acre", null],
  ["Fractional gunta area", "EXTENT", "0.5 gunta", "0.0125 acre", null],
  ["Printed comma separates compound units", "EXTENT", "1 acre, 20 guntas", "1.5 acre", null],
  ["Printed and separates compound units", "EXTENT", "1 acre and 20 guntas", "1.5 acre", null],
  ["Dotted square footage unit", "EXTENT", "43560 sq. ft.", "1 acre", null],
  ["Unsupported regional unit stays unresolved", "EXTENT", "1 bigha", "1 acre", "EXTENT_UNRESOLVED"],
  ["Ambiguous area without a unit", "EXTENT", "1.5", "1.5 acre", "EXTENT_UNRESOLVED"],
];

export const goals: readonly Goal[] = ["inherit", "sell", "borrow"];
export const required: Record<Goal, readonly SourceKind[]> = {
  inherit: ["RTC", "MUTATION", "RELATIONSHIP"], sell: ["RTC", "DEED", "ENCUMBRANCE", "SKETCH"], borrow: ["RTC", "ENCUMBRANCE"],
};
export const ready: Record<Goal, readonly [string, string, string]> = {
  inherit: ["READY_FOR_REVENUE_ENQUIRY", "UNKNOWN_HEIRS_REMAIN_UNRESOLVED", "REVENUE"],
  sell: ["READY_FOR_TITLE_AND_SURVEY_ENQUIRY", "ASK_SURVEY_REQUIREMENTS", "REGISTRATION"],
  borrow: ["READY_FOR_LENDER_ENQUIRY", "ASK_LENDER_REQUIREMENTS", "LENDER"],
};
export const informScenarios = [
  "clean", "missing-rtc", "stale-rtc", "future-rtc", "missing-support", "stale-support", "parcel-conflict",
  "extent-conflict", "unknown-area", "unreviewed-rtc", "expired-pack", "wrong-pack-version",
] as const;

export const valuations = [
  ["Five qualified sales", "five", "LOW", "147000000", "168000000"],
  ["Nine sales use the observed span", "nine", "LOW", "147000000", "159000000"],
  ["Ten sales use interpolated percentiles", "ten", "MODERATE", "148350000", "159150000"],
  ["Four eligible sales", "four", "THIN_SAMPLE"],
  ["Single independent transaction group", "one-group", "THIN_SAMPLE"],
  ["Duplicate transaction references", "duplicate", "INVALID_EVIDENCE"],
  ["Listings among the reviewed sale rows", "listing", "INVALID_EVIDENCE"],
  ["Related-party sale included in sample", "related", "INVALID_EVIDENCE"],
  ["Comparable outside the published age window", "old-sale", "INVALID_EVIDENCE"],
  ["Date in the future", "future-sale", "INVALID_EVIDENCE"],
  ["Excessive rate dispersion", "dispersed", "DISPERSION"],
  ["Unreviewed subject area", "no-subject", "SUBJECT_UNRESOLVED"],
  ["Conflicting subject parcel", "subject-conflict", "SUBJECT_CONFLICT"],
  ["Expired local pack", "old-pack", "PACK_UNAVAILABLE"],
] as const;
