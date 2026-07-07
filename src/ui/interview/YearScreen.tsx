import { useReturnStore } from "../../store/store";
import { SUPPORTED_ASSESSMENT_YEARS, getConfig } from "../../config";
import type { AssessmentYear } from "../../config/types";
import { Screen, ChoiceCards, Explainer, type Choice } from "../components";

export function YearScreen() {
  const ay = useReturnStore((s) => s.ret.assessmentYear);
  const setAy = useReturnStore((s) => s.setAssessmentYear);

  // Show newest first so the default (most recent) reads at the top.
  const years = [...SUPPORTED_ASSESSMENT_YEARS].sort().reverse();
  const options: Choice<AssessmentYear>[] = years.map((y) => ({
    value: y,
    label: `Money you earned during FY ${getConfig(y).financialYear}`,
    hint: `You file this return in ${y}`,
  }));

  return (
    <Screen
      eyebrow="Which year"
      title="Which year's income are we filing for?"
      intro={<p>Pick the year you earned the money — not the year you're filing in.</p>}
    >
      <ChoiceCards
        options={options}
        selected={[ay]}
        onToggle={(v) => setAy(v)}
      />
      <Explainer label="Not sure which to pick?">
        A “financial year” (FY) runs 1 April to 31 March. You file the return in the
        following year, called the “assessment year” (AY). Most people filing now want
        the most recent financial year — the top option.
      </Explainer>
    </Screen>
  );
}
