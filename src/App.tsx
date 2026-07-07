import { useReturnStore } from "./store/store";
import { buildScreens } from "./ui/interview/screens";
import { ProgressBar } from "./ui/components";

export default function App() {
  const flow = useReturnStore((s) => s.flow);
  const step = useReturnStore((s) => s.step);
  const setStep = useReturnStore((s) => s.setStep);
  const reset = useReturnStore((s) => s.reset);

  const screens = buildScreens(flow);
  const current = Math.min(step, screens.length - 1);
  const screen = screens[current];
  const isFirst = current === 0;
  const isLast = current === screens.length - 1;

  return (
    <div className="app">
      <header className="app-header">
        <span className="brand">ITR&nbsp;Assistant</span>
        {current > 0 && (
          <button
            className="link"
            onClick={() => {
              if (confirm("Start over and clear everything you've entered?")) {
                reset();
              }
            }}
          >
            Start over
          </button>
        )}
      </header>

      <ProgressBar fraction={screens.length > 1 ? current / (screens.length - 1) : 0} />

      <main className="content">{screen.node}</main>

      <footer className="nav-wrap">
        <div className="nav-buttons">
          <button className="secondary" disabled={isFirst} onClick={() => setStep(current - 1)}>
            Back
          </button>
          {!isLast && (
            <button className="primary" onClick={() => setStep(current + 1)}>
              {screen.next ?? "Continue"}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
