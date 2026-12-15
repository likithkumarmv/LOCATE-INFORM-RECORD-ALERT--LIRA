import { useState } from "react";
import "./demo-upgrades.css";

// These numbers are invented for the public simulator, not a valuation model.
const sampleRates = [420000, 480000, 450000, 510000, 470000];
export function illustrativeBlend(count: number) {
  const n = Math.max(0, Math.min(sampleRates.length, Math.trunc(count)));
  const guidance = 300000, income = 400000, prior = (guidance + income) / 2;
  const weight = n / (n + 5);
  const average = n ? sampleRates.slice(0, n).reduce((a, b) => a + b, 0) / n : 0;
  return { n, weight, rate: prior * (1 - weight) + average * weight };
}

export function DemoUpgrades({ goal, lang }: { goal: "inherit" | "sell" | "borrow"; lang: "en" | "kn" }) {
  const [count, setCount] = useState(2);
  const [privatePreview, setPrivatePreview] = useState(false);
  const [hash, setHash] = useState("");
  const [hashError, setHashError] = useState(false);
  const en = lang === "en";
  const result = illustrativeBlend(count);
  async function hashSample() {
    try {
      const bytes = new TextEncoder().encode("LiRA fictional RTC sample | parcel DEMO-303 | area 2.14 acres");
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      setHash(Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join(""));
      setHashError(false);
    } catch { setHashError(true); }
  }
  return <section className="demo-upgrades" aria-label={en ? "Explore proposed upgrades" : "ಪ್ರಸ್ತಾವಿತ ಸುಧಾರಣೆಗಳನ್ನು ನೋಡಿ"}>
    <div className="demo-upgrades-head"><span className="demo-eyebrow">{en ? "EXPERIMENTAL · FICTIONAL DATA" : "ಪ್ರಾಯೋಗಿಕ · ಕಲ್ಪಿತ ಮಾಹಿತಿ"}</span><h2>{en ? "Explore the next version" : "ಮುಂದಿನ ಆವೃತ್ತಿಯನ್ನು ಅನ್ವೇಷಿಸಿ"}</h2><p>{en ? "Try proposed ideas using sample data in your browser. These previews do not change a case." : "ನಿಮ್ಮ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಮಾದರಿ ಮಾಹಿತಿಯೊಂದಿಗೆ ಪ್ರಸ್ತಾವಿತ ಆಲೋಚನೆಗಳನ್ನು ಪ್ರಯತ್ನಿಸಿ. ಇವು ಪ್ರಕರಣವನ್ನು ಬದಲಾಯಿಸುವುದಿಲ್ಲ."}</p></div>
    <div className="demo-upgrades-grid">
      {goal === "borrow" && <article><h3>{en ? "Sparse-sales teaching tool" : "ಕಡಿಮೆ ಮಾರಾಟಗಳ ಅಧ್ಯಯನ ಸಾಧನ"}</h3><p>{en ? "Change the number of fictional sales to see how a simple weighted average moves towards them." : "ಕಲ್ಪಿತ ಮಾರಾಟಗಳ ಸಂಖ್ಯೆಯನ್ನು ಬದಲಾಯಿಸಿ ಸರಾಸರಿ ಹೇಗೆ ಬದಲಾಗುತ್ತದೆ ನೋಡಿ."}</p><label htmlFor="demo-comparables">{en ? "Fictional comparable sales" : "ಕಲ್ಪಿತ ಹೋಲಿಕೆ ಮಾರಾಟಗಳು"}: <strong>{result.n}</strong></label><input id="demo-comparables" type="range" min="0" max="5" step="1" value={count} onChange={e => setCount(Number(e.target.value))} /><dl><div><dt>{en ? "Weight given to sales" : "ಮಾರಾಟಕ್ಕೆ ನೀಡಿದ ತೂಕ"}</dt><dd>{(result.weight * 100).toFixed(1)}%</dd></div><div><dt>{en ? "Illustrative rate / acre" : "ಮಾದರಿ ದರ / ಎಕರೆ"}</dt><dd>₹{Math.round(result.rate).toLocaleString("en-IN")}</dd></div></dl><p className="demo-upgrades-caution">{en ? "Invented inputs and uncalibrated formula. Not a market value, confidence interval, loan limit or lending recommendation. LiRA still abstains from live numeric valuations." : "ಕಲ್ಪಿತ ಮಾಹಿತಿ ಮತ್ತು ಪರೀಕ್ಷಿಸದ ಸೂತ್ರ. ಇದು ಮಾರುಕಟ್ಟೆ ಮೌಲ್ಯ, ಸಾಲದ ಮಿತಿ ಅಥವಾ ಶಿಫಾರಸು ಅಲ್ಲ."}</p></article>}
      {goal === "inherit" && <article><h3>{en ? "Shared-device privacy preview" : "ಹಂಚಿದ ಸಾಧನದ ಗೌಪ್ಯತೆ ಮುನ್ನೋಟ"}</h3><p>{en ? "Compare a neutral notice with a fictional private read-back." : "ತಟಸ್ಥ ಸೂಚನೆ ಮತ್ತು ಖಾಸಗಿ ಮಾದರಿ ಸಂದೇಶವನ್ನು ಹೋಲಿಸಿ."}</p><div className="demo-upgrades-preview"><small>{privatePreview ? (en ? "PRIVATE PREVIEW" : "ಖಾಸಗಿ ಮುನ್ನೋಟ") : (en ? "NEUTRAL PREVIEW" : "ತಟಸ್ಥ ಮುನ್ನೋಟ")}</small><p>{privatePreview ? (en ? "H2, a fictional family record needs your review. You can request a person or a later time." : "H2, ಕಲ್ಪಿತ ಕುಟುಂಬ ದಾಖಲೆಯನ್ನು ಪರಿಶೀಲಿಸಿ. ಒಬ್ಬ ವ್ಯಕ್ತಿಯನ್ನು ಅಥವಾ ನಂತರದ ಸಮಯವನ್ನು ಕೇಳಬಹುದು.") : (en ? "You have a message. Contact your chosen desk when it is safe." : "ನಿಮಗೆ ಒಂದು ಸಂದೇಶವಿದೆ. ಸುರಕ್ಷಿತವಾದಾಗ ನಿಮ್ಮ ಆಯ್ಕೆಯ ಡೆಸ್ಕ್ ಸಂಪರ್ಕಿಸಿ.")}</p></div><button type="button" onClick={() => setPrivatePreview(!privatePreview)}>{privatePreview ? (en ? "Show neutral notice" : "ತಟಸ್ಥ ಸೂಚನೆ ತೋರಿಸಿ") : (en ? "Show private preview" : "ಖಾಸಗಿ ಮುನ್ನೋಟ ತೋರಿಸಿ")}</button><p className="demo-upgrades-caution">{en ? "Preview only: no PIN, device lock or message delivery is implemented here." : "ಇದು ಕೇವಲ ಮುನ್ನೋಟ; PIN ಅಥವಾ ಸಂದೇಶ ಕಳುಹಿಸುವುದಿಲ್ಲ."}</p></article>}
      <article><h3>{en ? "Evidence integrity preview" : "ಸಾಕ್ಷ್ಯದ ಸಮಗ್ರತೆ ಮುನ್ನೋಟ"}</h3><p>{en ? "Compute a SHA-256 digest of a fixed fictional record in your browser." : "ಕಲ್ಪಿತ ದಾಖಲೆಯ SHA-256 ಗುರುತನ್ನು ನಿಮ್ಮ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಲೆಕ್ಕಿಸಿ."}</p><button type="button" onClick={hashSample}>{en ? "Hash sample record" : "ಮಾದರಿ ದಾಖಲೆ ಹ್ಯಾಶ್ ಮಾಡಿ"}</button>{hash && <p className="demo-upgrades-hash" aria-live="polite"><strong>SHA-256</strong><code>{hash}</code></p>}{hashError && <p role="alert">{en ? "Hashing is unavailable in this browser or connection." : "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಹ್ಯಾಶಿಂಗ್ ಲಭ್ಯವಿಲ್ಲ."}</p>}<p className="demo-upgrades-caution">{en ? "A hash can help detect changes; it does not prove authenticity or create a signed statutory certificate. Section 63 declarations require appropriate human completion and review." : "ಹ್ಯಾಶ್ ಬದಲಾವಣೆ ಪತ್ತೆಗೆ ಸಹಾಯಕ; ಅದು ದಾಖಲೆಯ ಸತ್ಯಾಸತ್ಯತೆ ಅಥವಾ ಸಹಿ ಮಾಡಿದ ಪ್ರಮಾಣಪತ್ರವಲ್ಲ."}</p><a href="https://www.indiacode.nic.in/indiacode/bitstream/123456789/20063/1/aa202347.pdf" target="_blank" rel="noopener noreferrer">{en ? "Read the Bharatiya Sakshya Adhiniyam ↗" : "ಭಾರತೀಯ ಸಾಕ್ಷ್ಯ ಅಧಿನಿಯಮ ಓದಿ ↗"}</a></article>
    </div>
  </section>;
}
