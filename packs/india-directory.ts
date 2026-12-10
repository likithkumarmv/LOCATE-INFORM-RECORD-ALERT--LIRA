// Official directory facts snapshot. Build and runtime require no outgoing connection.
const igod = "https://igod.gov.in/sg/states";
const ngdrs = "https://ngdrs.gov.in/NGDRS_Website/state_ut_links.php";
const dilrmp = "https://dilrmp.gov.in/dilrmpold/physcial/report/pdf/stateror";
const legalAid = "https://nalsa.gov.in/legal-aid/";

export const directoryRelease = {
  country: "IN",
  version: "india-directory-2026-12-09",
  sourcesReviewedOn: "2026-12-09",
  sources: { government: igod, registration: ngdrs, landRecords: dilrmp, legalAid },
} as const;

type LinkKind = "GOVERNMENT_DIRECTORY" | "REGISTRATION" | "RECORD_OF_RIGHTS" | "CADASTRAL_MAP" | "LAND_RECORDS_DEPARTMENT" | "LEGAL_AID";
interface SourceLink { kind: LinkKind; url: string; citedBy: string; area?: string }
interface DirectorySeed {
  code: string;
  name: string;
  kind: "STATE" | "UNION_TERRITORY";
  portals: readonly SourceLink[];
}

const publishedRegistration = (url: string, area?: string): SourceLink => ({
  kind: "REGISTRATION", url, citedBy: ngdrs, ...(area ? { area } : {}),
});
const publishedRecord = (url: string): SourceLink => ({ kind: "RECORD_OF_RIGHTS", url, citedBy: dilrmp });
const publishedMap = (url: string): SourceLink => ({ kind: "CADASTRAL_MAP", url, citedBy: dilrmp });
const direct = (kind: LinkKind, url: string): SourceLink => ({ kind, url, citedBy: url });

const seeds: DirectorySeed[] = [
  { code: "AN", name: "Andaman and Nicobar Islands", kind: "UNION_TERRITORY", portals: [
    publishedRegistration("https://onlineregistrationani.gov.in/"),
  ] },
  { code: "AP", name: "Andhra Pradesh", kind: "STATE", portals: [
    publishedRegistration("https://registration.ap.gov.in/igrs"),
    publishedMap("https://bhunaksha.ap.gov.in/bhunakshaplp/28/index.jsp"),
  ] },
  { code: "AR", name: "Arunachal Pradesh", kind: "STATE", portals: [
    publishedRegistration("https://ngdrs.arunachal.gov.in/NGDRS_AR/"),
  ] },
  { code: "AS", name: "Assam", kind: "STATE", portals: [
    publishedRegistration("https://ngdrs.assam.gov.in/"),
  ] },
  { code: "BR", name: "Bihar", kind: "STATE", portals: [
    publishedRegistration("https://nibandhan.bihar.gov.in/"), publishedMap("https://bhunaksha.bihar.gov.in/"),
  ] },
  { code: "CH", name: "Chandigarh", kind: "UNION_TERRITORY", portals: [
    publishedRegistration("https://ngdrs.chd.gov.in/NGDRS_CH/"), publishedRecord("https://revenue.chd.gov.in/Nakal.aspx"),
  ] },
  { code: "CG", name: "Chhattisgarh", kind: "STATE", portals: [
    publishedRegistration("https://www.ngdrs.cg.gov.in/NGDRS_CG/"), publishedRecord("https://bhuiyan.cg.nic.in/"),
    publishedMap("https://bhunaksha.cg.nic.in"),
  ] },
  { code: "ND", name: "Dadra and Nagar Haveli and Daman and Diu", kind: "UNION_TERRITORY", portals: [
    publishedRegistration("https://ngdrs.dnh.gov.in/", "Dadra and Nagar Haveli"),
    { kind: "GOVERNMENT_DIRECTORY", url: "https://ddd.gov.in/", citedBy: ngdrs, area: "Daman and Diu" },
  ] },
  { code: "DL", name: "Delhi", kind: "UNION_TERRITORY", portals: [
    publishedRegistration("https://ngdrs.delhi.gov.in/NGDRS_DL/"),
  ] },
  { code: "GA", name: "Goa", kind: "STATE", portals: [
    publishedRegistration("https://ngdrsgoa.gov.in/NGDRS_GA/"), publishedRecord("https://dslr.goa.gov.in"),
    publishedMap("https://bhunaksha.goa.gov.in/bhunaksha"),
  ] },
  { code: "GJ", name: "Gujarat", kind: "STATE", portals: [
    publishedRegistration("https://garvi.gujarat.gov.in/"),
    { kind: "RECORD_OF_RIGHTS", url: "https://anyror.gujarat.gov.in/", citedBy: "https://revenuedepartment.gujarat.gov.in/online-services" },
  ] },
  { code: "HR", name: "Haryana", kind: "STATE", portals: [publishedRegistration("https://jamabandi.nic.in/")] },
  { code: "HP", name: "Himachal Pradesh", kind: "STATE", portals: [
    publishedRegistration("https://ngdrshp.gov.in/NGDRS_HP_LIVE/"), publishedRecord("https://himbhoomilmk.nic.in/viewlandrecords.aspx"),
  ] },
  { code: "JK", name: "Jammu and Kashmir", kind: "UNION_TERRITORY", portals: [
    publishedRegistration("https://ngdrs.jk.gov.in/"), publishedRecord("https://landrecords.jk.gov.in/Dashboard/Home"),
  ] },
  { code: "JH", name: "Jharkhand", kind: "STATE", portals: [
    publishedRegistration("https://jharnibandhan.gov.in/"), publishedRecord("https://jharbhoomi.jharkhand.gov.in/"),
    publishedMap("https://jharbhunaksha.jharkhand.gov.in/"),
  ] },
  { code: "KA", name: "Karnataka", kind: "STATE", portals: [
    publishedRegistration("https://igr.karnataka.gov.in/"), publishedRecord("https://landrecords.karnataka.gov.in/service2/"),
  ] },
  { code: "KL", name: "Kerala", kind: "STATE", portals: [
    publishedRegistration("https://keralaregistration.gov.in/"), direct("LAND_RECORDS_DEPARTMENT", "https://entebhoomi.kerala.gov.in/web/home"),
  ] },
  { code: "LA", name: "Ladakh", kind: "UNION_TERRITORY", portals: [publishedRegistration("https://ngdrs.ladakh.gov.in/")] },
  { code: "LD", name: "Lakshadweep", kind: "UNION_TERRITORY", portals: [
    { kind: "GOVERNMENT_DIRECTORY", url: "https://lakshadweep.gov.in/", citedBy: ngdrs },
  ] },
  { code: "MP", name: "Madhya Pradesh", kind: "STATE", portals: [publishedRegistration("https://www.mpigr.gov.in/")] },
  { code: "MH", name: "Maharashtra", kind: "STATE", portals: [
    publishedRegistration("https://isarita.igrmaharashtra.gov.in/PDE_2_0/"), publishedRecord("https://mahabhumi.gov.in/mahabhumilink"),
    publishedMap("https://mahabhunakasha.mahabhumi.gov.in/27/index.jsp"),
  ] },
  { code: "MN", name: "Manipur", kind: "STATE", portals: [
    publishedRegistration("https://ngdrsmanipur.nic.in/NGDRS_MN/"), publishedRecord("https://louchapathap.nic.in"),
  ] },
  { code: "ML", name: "Meghalaya", kind: "STATE", portals: [publishedRegistration("https://ngdrs.meghalaya.gov.in/")] },
  { code: "MZ", name: "Mizoram", kind: "STATE", portals: [publishedRegistration("https://igr.mizoram.gov.in/")] },
  { code: "NL", name: "Nagaland", kind: "STATE", portals: [
    direct("LAND_RECORDS_DEPARTMENT", "https://dlrs.nagaland.gov.in/"), direct("RECORD_OF_RIGHTS", "https://www.lrsror.nagaland.gov.in/home"),
  ] },
  { code: "OD", name: "Odisha", kind: "STATE", portals: [
    publishedRegistration("https://igrodisha.gov.in/"),
    { kind: "RECORD_OF_RIGHTS", url: "https://bhulekh.odisha.gov.in/", citedBy: "https://rtiodisha.gov.in/Pages/printAllManual/office_id%3A2657/lang%3A" },
  ] },
  { code: "PY", name: "Puducherry", kind: "UNION_TERRITORY", portals: [publishedRegistration("https://regnec.py.gov.in/")] },
  { code: "PB", name: "Punjab", kind: "STATE", portals: [
    publishedRegistration("https://easyregistry.punjab.gov.in/"), publishedRecord("https://jamabandi.punjab.gov.in"),
  ] },
  { code: "RJ", name: "Rajasthan", kind: "STATE", portals: [publishedRegistration("https://epanjiyan.rajasthan.gov.in/")] },
  { code: "SK", name: "Sikkim", kind: "STATE", portals: [
    direct("REGISTRATION", "https://registry.sikkim.gov.in/home/index"),
  ] },
  { code: "TN", name: "Tamil Nadu", kind: "STATE", portals: [
    publishedRegistration("https://tnreginet.gov.in/"), publishedRecord("https://eservices.tn.gov.in"),
  ] },
  { code: "TS", name: "Telangana", kind: "STATE", portals: [publishedRegistration("https://registration.telangana.gov.in/")] },
  { code: "TR", name: "Tripura", kind: "STATE", portals: [
    publishedRegistration("https://ngdrs.tripura.gov.in/NGDRS_TR/"), publishedRecord("https://jami.tripura.gov.in/site/index_eng.htm"),
    publishedMap("https://bhunaksha.tripura.gov.in/bhunaksha/"),
  ] },
  { code: "UK", name: "Uttarakhand", kind: "STATE", portals: [
    direct("REGISTRATION", "https://registration.uk.gov.in/"), publishedRecord("https://bhulekh.uk.gov.in"),
    publishedMap("https://bhunaksha.uk.gov.in"),
  ] },
  { code: "UP", name: "Uttar Pradesh", kind: "STATE", portals: [
    publishedRegistration("https://igrsup.gov.in/"), direct("RECORD_OF_RIGHTS", "https://upbhulekh.gov.in/bhulekh/"),
    publishedMap("https://upbhunaksha.gov.in/"),
  ] },
  { code: "WB", name: "West Bengal", kind: "STATE", portals: [publishedRegistration("https://wbregistration.gov.in/")] },
];

export function jurisdictionDirectory(showSyntheticDeskDemo: boolean) {
  return seeds.map(({ code, name, kind }) => ({
    code, name, kind, publicService: "SOURCE_DIRECTORY" as const,
    syntheticDeskDemo: showSyntheticDeskDemo && code === "KA",
  }));
}

export function directoryEntry(code: string, showSyntheticDeskDemo: boolean) {
  const seed = seeds.find(row => row.code === code);
  if (!seed) return undefined;
  return {
    code: seed.code, name: seed.name, kind: seed.kind, publicService: "SOURCE_DIRECTORY" as const,
    syntheticDeskDemo: showSyntheticDeskDemo && code === "KA",
    links: [
      { kind: "GOVERNMENT_DIRECTORY", url: "https://igod.gov.in/sg/" + code + "/categories", citedBy: igod },
      ...seed.portals,
      { kind: "LEGAL_AID", url: legalAid, citedBy: legalAid },
    ] satisfies SourceLink[],
  };
}

