import type { Case } from "./case";
import type { StateCode } from "../../packages/domain/v2/states";
import { session } from "./api";
import { Card, Form, useText } from "./ui";

type Preparation = {
  state: StateCode;
  stateName: string;
  portal: string | null;
  channel: string;
  records: string[];
  sources: { id: string; kind: string }[];
  steps: { code: string; prompt: string; review: { sourceIds: string[]; at: string; current: boolean } | null }[];
};

export function StatePreparation({ kase, preparation, reload }: { kase: Case; preparation: Preparation; reload: () => void }) {
  const { lang, t } = useText();
  const copy = (en: string, kn: string) => lang === "en" ? en : kn;
  const reviewer = session?.role === "REVIEWER" || session?.role === "CENTRAL_REVIEWER";
  return <Card title={copy("State preparation", "ರಾಜ್ಯ ದಾಖಲೆ ಸಿದ್ಧತೆ") + " · " + preparation.stateName}>
    <p>{preparation.channel} · {preparation.records.join(" · ")}</p>
    {preparation.portal && <p><a href={preparation.portal} target="_blank" rel="noreferrer">{copy("Open official land records service", "ಅಧಿಕೃತ ಭೂ ದಾಖಲೆ ಸೇವೆ ತೆರೆಯಿರಿ")}</a></p>}
    <p>{copy("Record the local checks here. Submit filings through the competent office.", "ಸ್ಥಳೀಯ ಪರಿಶೀಲನೆಗಳನ್ನು ಇಲ್ಲಿ ದಾಖಲಿಸಿ. ಅರ್ಜಿಯನ್ನು ಸಂಬಂಧಿತ ಕಚೇರಿಯಲ್ಲಿ ಸಲ್ಲಿಸಿ.")}</p>
    {preparation.steps.map(step => <details className="finding" key={preparation.state + step.code}>
      <summary>{step.prompt} · {step.review?.current ? copy("Reviewed", "ಪರಿಶೀಲಿಸಲಾಗಿದೆ") : step.review ? copy("Evidence changed. Review again.", "ಸಾಕ್ಷ್ಯ ಬದಲಾಗಿದೆ. ಮತ್ತೆ ಪರಿಶೀಲಿಸಿ.") : copy("Needs review", "ಪರಿಶೀಲನೆ ಅಗತ್ಯ")}</summary>
      {step.review && <p>{step.review.at.slice(0, 10)} · {step.review.sourceIds.join(", ")}</p>}
      {reviewer && (preparation.sources.length ? <Form busy={kase.busy} submit="save" onSubmit={async values => {
        if (!values.source || !values.reviewed) return;
        const saved = await kase.write("/state-workflow-review", { state: preparation.state, step: step.code, sourceIds: [values.source] });
        if (saved) reload();
        return saved;
      }}>
        <label className="field"><span>{copy("Source checked", "ಪರಿಶೀಲಿಸಿದ ಮೂಲ")}</span>
          <select name="source" required defaultValue=""><option value="">—</option>
            {preparation.sources.map(source => <option key={source.id} value={source.id}>{t(source.kind)} · {source.id}</option>)}
          </select>
        </label>
        <label className="check"><input type="checkbox" name="reviewed" required />
          <span>{copy("I checked this step against the selected source and applicable local requirements.", "ಆಯ್ದ ಮೂಲ ಮತ್ತು ಸ್ಥಳೀಯ ಅವಶ್ಯಕತೆಗಳ ವಿರುದ್ಧ ಈ ಹಂತವನ್ನು ಪರಿಶೀಲಿಸಿದ್ದೇನೆ.")}</span></label>
      </Form> : <p>{copy("Add a source in the Documents tab before recording a review.", "ಪರಿಶೀಲನೆ ದಾಖಲಿಸುವ ಮೊದಲು ದಾಖಲೆಗಳ ಟ್ಯಾಬ್‌ನಲ್ಲಿ ಮೂಲ ಸೇರಿಸಿ.")}</p>)}
    </details>)}
  </Card>;
}
