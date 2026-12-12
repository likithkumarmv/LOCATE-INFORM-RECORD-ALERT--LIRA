/** What a record says against what the applicant declared. Staff confirm each value from the paper; OCR only helps them read it. */
export const docTypes = ["RATION_CARD", "DEATH_CERT", "RTC_PAHANI", "AKARBAND", "ENCUMBRANCE_CERT", "VAMSHAVRUKSHA", "ESWATHU_FORM9_11B", "MASKED_ID", "OTHER"] as const;
export interface DocFields {
  membersOnDocument?: number; unlistedMembers?: number; kharabBGuntas?: number; col10?: "NONE" | "PTCL_GRANT" | "DARKHAST";
  col11Liability?: boolean; col11CourtStay?: boolean; col12Mismatch?: boolean;
}
export interface Discrepancy { code: string; severity: "BLOCKER" | "WARNING" | "INFO"; summaryEn: string; summaryKn: string }
const flag = (code: string, severity: Discrepancy["severity"], summaryEn: string, summaryKn: string): Discrepancy => ({ code, severity, summaryEn, summaryKn });

export function diffDocument(fields: DocFields, declaredPeople: number): Discrepancy[] {
  const found: Discrepancy[] = [];
  const unlisted = Math.max(fields.unlistedMembers ?? 0, (fields.membersOnDocument ?? 0) - declaredPeople);
  if (unlisted > 0) found.push(flag("MEMBER_NOT_DECLARED", "BLOCKER", unlisted + " person(s) on this record are not in the declared family.", "ಈ ದಾಖಲೆಯಲ್ಲಿರುವ " + unlisted + " ವ್ಯಕ್ತಿ(ಗಳು) ಘೋಷಿತ ಕುಟುಂಬದಲ್ಲಿಲ್ಲ."));
  if ((fields.kharabBGuntas ?? 0) > 0) found.push(flag("KHARAB_B_PRESENT", "WARNING", "Pot kharab B is public land and counts as nothing privately owned.", "ಖರಾಬ್ ಬಿ ಸಾರ್ವಜನಿಕ ಜಾಗ; ಖಾಸಗಿ ಮಾಲೀಕತ್ವವಲ್ಲ."));
  if (fields.col10 && fields.col10 !== "NONE") found.push(flag("GRANT_LAND", "WARNING", "Column 10 shows granted land. Transfer limits may apply.", "ಕಾಲಂ 10 ಮಂಜೂರಾದ ಜಮೀನು ತೋರಿಸುತ್ತದೆ. ವರ್ಗಾವಣೆ ನಿರ್ಬಂಧ ಇರಬಹುದು."));
  if (fields.col11CourtStay) found.push(flag("COURT_STAY", "BLOCKER", "Column 11 shows a court stay.", "ಕಾಲಂ 11 ನ್ಯಾಯಾಲಯದ ತಡೆ ತೋರಿಸುತ್ತದೆ."));
  if (fields.col11Liability) found.push(flag("OPEN_LIABILITY", "WARNING", "Column 11 shows an open loan or charge.", "ಕಾಲಂ 11 ಬಾಕಿ ಸಾಲ ಅಥವಾ ಹೊರೆ ತೋರಿಸುತ್ತದೆ."));
  if (fields.col12Mismatch) found.push(flag("CULTIVATOR_MISMATCH", "WARNING", "The cultivator in column 12 is not the holder.", "ಕಾಲಂ 12 ರ ಸಾಗುವಳಿದಾರ ಹಿಡುವಳಿದಾರರಲ್ಲ."));
  return found;
}
