import { useEffect, useState } from "react";
import { ApiError, request, session } from "./api";
import { useText } from "./ui";
import { offlineSlots, readOfflineDraft, removeOfflineDraft, saveOfflineDraft, type OfflinePath } from "./offline-sync";

export function useOfflineCase(id: string, base: string, reload: () => void) {
  const { lang } = useText();
  const [passphrase, setPassphrase] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [pending, setPending] = useState<OfflinePath[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState<{ path: OfflinePath; key: string; draft: object; version: number; current: unknown }>();
  const seat = session;
  const scope = JSON.stringify([seat?.org, seat?.uid, id]);
  const allowed = Boolean(seat?.uid && ["OPERATOR", "REVIEWER", "CENTRAL_REVIEWER"].includes(seat.role));
  const copy = (en: string, kn: string) => lang === "en" ? en : kn;
  const refresh = () => offlineSlots(scope).then(setPending);
  useEffect(() => {
    let active = true;
    setPassphrase(""); setEnabled(false); setPending([]); setMessage(""); setConflict(undefined);
    if (allowed) void offlineSlots(scope).then(rows => { if (active) setPending(rows); }).catch(() => {});
    return () => { active = false; };
  }, [allowed, scope]);
  const sameSeat = () => seat?.uid === session?.uid && seat?.org === session?.org && seat?.role === session?.role;
  const offlineEnabled = allowed && enabled && passphrase.length >= 12;

  async function queue(path: OfflinePath, body: Record<string, unknown>, version: number) {
    if (!offlineEnabled || !sameSeat() || busy) {
      if (enabled && passphrase.length < 12) setMessage(copy("Enter a draft passphrase of at least 12 characters.", "ಕನಿಷ್ಠ 12 ಅಕ್ಷರಗಳ ಕರಡು ಪ್ರವೇಶ ಪದ ನೀಡಿ."));
      return;
    }
    setBusy(true);
    try {
      await saveOfflineDraft(scope, path, body, version, passphrase);
      await refresh();
      setMessage(copy("Draft encrypted on this device. Sync it when you reconnect.", "ಕರಡು ಈ ಸಾಧನದಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿ ಉಳಿಸಲಾಗಿದೆ. ಸಂಪರ್ಕ ಬಂದಾಗ ಸಲ್ಲಿಸಿ."));
      return { id: "local-draft", status: "QUEUED_LOCALLY" };
    } catch {
      setMessage(copy("Could not save the draft. Check device storage or sync the existing draft of this type.", "ಕರಡು ಉಳಿಸಲಾಗಲಿಲ್ಲ. ಸಾಧನದ ಸಂಗ್ರಹ ಪರಿಶೀಲಿಸಿ ಅಥವಾ ಇದೇ ಬಗೆಯ ಕರಡನ್ನು ಸಲ್ಲಿಸಿ."));
    } finally { setBusy(false); }
  }

  async function replay(path: OfflinePath, reviewed?: { key: string; version: number }) {
    if (busy) return;
    setBusy(true);
    setConflict(undefined);
    try {
      const { draft, encrypted } = await readOfflineDraft(scope, path, passphrase);
      if (!sameSeat() || !allowed) return;
      if (reviewed && reviewed.key !== draft.key) throw new Error("DRAFT_CHANGED");
      try {
        await request(base + path, { body: draft.body, key: draft.key, version: reviewed?.version ?? draft.version });
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 412) throw error;
        const view = await request<{ version: number; profile: unknown; documents: { docType: string; sourceReviewedAt?: string }[] }>(base + "/upgrades");
        if (!sameSeat()) return;
        setConflict({ path, key: draft.key, draft: draft.body, version: view.version,
          current: path === "/land-profile" ? view.profile : view.documents.map(({ docType, sourceReviewedAt }) => ({ docType, sourceReviewedAt })) });
        setMessage(copy("The case changed. Compare both versions before applying your draft. If the draft needs changes, enter them in the current form.", "ಕಡತ ಬದಲಾಗಿದೆ. ಕರಡು ಸಲ್ಲಿಸುವ ಮೊದಲು ಎರಡೂ ಆವೃತ್ತಿಗಳನ್ನು ಹೋಲಿಸಿ. ಬದಲಾವಣೆಗಳಿದ್ದರೆ ಹಾಲಿ ನಮೂನೆಯಲ್ಲಿ ನಮೂದಿಸಿ."));
        reload();
        return;
      }
      await removeOfflineDraft(scope, path, encrypted);
      await refresh();
      setMessage(copy("Draft synced.", "ಕರಡು ಸಲ್ಲಿಸಲಾಗಿದೆ."));
      reload();
      dispatchEvent(new Event("lira:draft-synced"));
    } catch {
      setMessage(copy("Sync failed. Check your passphrase, access and connection. The draft is kept for retry.", "ಸಲ್ಲಿಕೆ ವಿಫಲವಾಗಿದೆ. ಪ್ರವೇಶ ಪದ, ಅನುಮತಿ ಮತ್ತು ಸಂಪರ್ಕವನ್ನು ಪರಿಶೀಲಿಸಿ. ಕರಡು ಉಳಿದಿದೆ."));
    } finally { setBusy(false); }
  }

  return { queue, busy, offlineEnabled: allowed && enabled, panel: allowed && <><details className="notice" open={pending.length > 0 || undefined}>
    <summary>{copy("Offline drafts", "ಆಫ್‌ಲೈನ್ ಕರಡುಗಳು")}{pending.length ? " · " + pending.length : ""}</summary>
    <p>{copy("Keep the case open to prepare a land profile or record reading without a connection. Enter a separate passphrase to save or sync a draft.", "ಸಂಪರ್ಕವಿಲ್ಲದೆ ಭೂ ವಿವರ ಅಥವಾ ದಾಖಲೆ ಓದನ್ನು ಸಿದ್ಧಪಡಿಸಲು ಕಡತ ತೆರೆದಿಡಿ. ಕರಡು ಉಳಿಸಲು ಅಥವಾ ಸಲ್ಲಿಸಲು ಪ್ರತ್ಯೇಕ ಪ್ರವೇಶ ಪದ ನೀಡಿ.")}</p>
    <label className="field"><span>{copy("Draft passphrase (at least 12 characters)", "ಕರಡು ಪ್ರವೇಶ ಪದ (ಕನಿಷ್ಠ 12 ಅಕ್ಷರಗಳು)")}</span>
      <input type="password" autoComplete="off" disabled={busy} value={passphrase} onChange={event => setPassphrase(event.target.value)} /></label>
    <label className="check"><input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} />
      <span>{copy("Save supported forms as encrypted drafts", "ಬೆಂಬಲಿತ ನಮೂನೆಗಳನ್ನು ಸುರಕ್ಷಿತ ಕರಡುಗಳಾಗಿ ಉಳಿಸಿ")}</span></label>
    {pending.map(path => <p className="row" key={path}>
      <span>{path === "/documents" ? copy("Record reading", "ದಾಖಲೆ ಓದು") : copy("Land profile", "ಭೂ ವಿವರ")}</span>
      <button type="button" className="btn" disabled={busy || passphrase.length < 12} onClick={() => void replay(path)}>{copy("Sync draft", "ಕರಡು ಸಲ್ಲಿಸಿ")}</button>
      <button type="button" className="btn btn-quiet" disabled={busy || passphrase.length < 12} onClick={async () => {
        if (!confirm(copy("Discard this saved draft?", "ಉಳಿಸಿದ ಕರಡು ಅಳಿಸಬೇಕೇ?"))) return;
        setBusy(true);
        try { const { encrypted } = await readOfflineDraft(scope, path, passphrase); await removeOfflineDraft(scope, path, encrypted); setConflict(undefined); await refresh(); }
        catch { setMessage(copy("Could not unlock the draft.", "ಕರಡು ತೆರೆಯಲಾಗಲಿಲ್ಲ.")); }
        finally { setBusy(false); }
      }}>{copy("Discard draft", "ಕರಡು ಅಳಿಸಿ")}</button>
    </p>)}
    {conflict && <div className="stack">
      <div className="split"><div><strong>{copy("Saved draft", "ಉಳಿಸಿದ ಕರಡು")}</strong><pre className="ocr">{JSON.stringify(conflict.draft, null, 2)}</pre></div><div><strong>{copy("Current case", "ಹಾಲಿ ಕಡತ")} · {conflict.version}</strong><pre className="ocr">{JSON.stringify(conflict.current, null, 2)}</pre></div></div>
      <button type="button" className="btn" disabled={busy || passphrase.length < 12} onClick={() => {
        if (confirm(copy("Apply this draft to the case version you just reviewed?", "ಈಗ ಪರಿಶೀಲಿಸಿದ ಕಡತದ ಆವೃತ್ತಿಗೆ ಕರಡು ಅನ್ವಯಿಸಬೇಕೇ?"))) void replay(conflict.path, conflict);
      }}>{copy("Apply draft to reviewed version", "ಪರಿಶೀಲಿಸಿದ ಆವೃತ್ತಿಗೆ ಕರಡು ಅನ್ವಯಿಸಿ")}</button>
    </div>}
  </details>{message && <p className="notice" role="status">{message}</p>}</> };
}
