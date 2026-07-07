import { useMemo, useState } from "react";
import { useReturnStore } from "../../store/store";
import { buildItrExport } from "../../itr/export";

export function DoneScreen() {
  const ret = useReturnStore((s) => s.ret);
  const [error, setError] = useState<string | null>(null);

  const result = useMemo(() => {
    try {
      setError(null);
      return buildItrExport(ret);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ret]);

  function download() {
    if (!result) return;
    const blob = new Blob([result.json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${result.selection.form}_${ret.assessmentYear}_${ret.personal.pan || "return"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="step done-step">
      <p className="eyebrow center">Almost there</p>
      <h2 className="question center">Your tax return is ready.</h2>

      {result ? (
        <>
          <p className="center muted">
            We'll file this as <strong>{friendlyForm(result.selection.form)}</strong> — the right
            form for your situation.
          </p>

          <div className="download-card">
            <button type="button" className="primary big" onClick={download}>
              Download your return file
            </button>
            <p className="muted small">
              A small <code>.json</code> file — this is what the government portal needs.
            </p>
          </div>

          <ol className="next-steps">
            <li>
              Go to <strong>incometax.gov.in</strong> and log in.
            </li>
            <li>
              Open <strong>e-File → Income Tax Return</strong>.
            </li>
            <li>
              Choose to <strong>upload a JSON file</strong>, and pick the file you just downloaded.
            </li>
            <li>Review the pre-filled details, then submit and e-verify.</li>
          </ol>

          <details className="breakdown">
            <summary>Show the technical file</summary>
            <p className={result.validation.valid ? "ok small" : "warn-text small"}>
              {result.validation.valid
                ? "Passes our basic checks."
                : `Please double-check: ${result.validation.errors.join("; ")}`}
            </p>
            <pre className="json">{result.json}</pre>
          </details>
        </>
      ) : (
        <div className="card warn">
          <h3>We can't build your file just yet</h3>
          <p>
            Your tax is calculated correctly and you can see the full result on the previous screen.
            The downloadable file for your particular situation ({friendlyForm(safeForm(ret))})
            isn't ready in this tool yet.
          </p>
          {error && <p className="muted small">{error}</p>}
        </div>
      )}

      <p className="disclaimer">
        This tool prepares your return — it doesn't file it for you. You submit and verify it on the
        government portal. It's a helpful aid, not professional tax advice.
      </p>
    </div>
  );
}

function friendlyForm(form: string): string {
  return `${form} (a standard income tax form)`;
}

function safeForm(ret: Parameters<typeof buildItrExport>[0]): string {
  try {
    return buildItrExport(ret).selection.form;
  } catch {
    return "ITR-2 / ITR-3";
  }
}
