import { useReturnStore } from "../../store/store";
import type { FlowState } from "../../store/store";
import { Screen, ChoiceCards, type Choice } from "../components";

type IncomeKind = "salary" | "house" | "investments" | "business" | "interest";

const OPTIONS: Choice<IncomeKind>[] = [
  { value: "salary", emoji: "💼", label: "A job or salary", hint: "You were paid by an employer" },
  {
    value: "interest",
    emoji: "🏦",
    label: "Interest or dividends",
    hint: "Savings, fixed deposits, shares",
  },
  { value: "house", emoji: "🏠", label: "Rent or a home loan", hint: "You own a house or flat" },
  {
    value: "investments",
    emoji: "📈",
    label: "Sold shares or property",
    hint: "You made a profit selling something",
  },
  {
    value: "business",
    emoji: "🧑‍💻",
    label: "Freelance or business",
    hint: "Self-employed or a small business",
  },
];

const FLAG: Record<IncomeKind, keyof FlowState> = {
  salary: "hasSalary",
  house: "hasHouse",
  investments: "hasInvestments",
  business: "hasBusiness",
  interest: "hasOtherInterest",
};

export function IncomeTypesScreen() {
  const flow = useReturnStore((s) => s.flow);
  const setFlow = useReturnStore((s) => s.setFlow);
  const update = useReturnStore((s) => s.update);

  const selected = (Object.keys(FLAG) as IncomeKind[]).filter((k) => flow[FLAG[k]]);

  function toggle(kind: IncomeKind) {
    const turningOff = !!flow[FLAG[kind]];
    setFlow({ [FLAG[kind]]: !turningOff });
    // Clear the section's data when unchecked so stale figures never affect tax.
    if (turningOff) clearSection(kind);
  }

  function clearSection(kind: IncomeKind) {
    switch (kind) {
      case "salary":
        return update({ salary: { grossSalary: 0, exemptAllowances: 0, professionalTax: 0 } });
      case "house":
        return update({ houseProperties: [] });
      case "investments":
        return update({ capitalGains: [] });
      case "business":
        return update({ business: { netProfit: 0, presumptiveIncome: 0, isPresumptive: false } });
      case "interest":
        return update({
          otherSources: { savingsInterest: 0, fixedDepositInterest: 0, dividends: 0, other: 0 },
          deductions: { s80TTA: 0, s80TTB: 0 },
        });
    }
  }

  return (
    <Screen
      eyebrow="Your money"
      title="Where did your money come from this year?"
      intro={<p>Pick everything that applies. We'll only ask about what you choose.</p>}
    >
      <ChoiceCards options={OPTIONS} selected={selected} multiple onToggle={toggle} />
      <p className="muted small">
        Nothing here? You can still continue — some people file a nil return.
      </p>
    </Screen>
  );
}
