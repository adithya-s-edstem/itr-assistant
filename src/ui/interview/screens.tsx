import type { ReactNode } from "react";
import type { FlowState } from "../../store/store";
import { WelcomeScreen } from "./WelcomeScreen";
import { YearScreen } from "./YearScreen";
import { AboutScreen } from "./AboutScreen";
import { IncomeTypesScreen } from "./IncomeTypesScreen";
import { SalaryScreen } from "./SalaryScreen";
import { PropertyScreen } from "./PropertyScreen";
import { InvestmentsScreen } from "./InvestmentsScreen";
import { BusinessScreen } from "./BusinessScreen";
import { InterestScreen } from "./InterestScreen";
import { DeductionsScreen } from "./DeductionsScreen";
import { TaxesPaidScreen } from "./TaxesPaidScreen";
import { ResultScreen } from "./ResultScreen";
import { DoneScreen } from "./DoneScreen";

export interface ScreenDef {
  id: string;
  /** Short label, used for the progress readout. */
  label: string;
  node: ReactNode;
  /** Text for the "advance" button on this screen. */
  next?: string;
}

/**
 * The ordered interview, built from the user's answers. Income-detail screens
 * only appear when the matching kind was chosen on the "Your money" screen, so
 * nobody ever sees a section that doesn't apply to them.
 */
export function buildScreens(flow: FlowState): ScreenDef[] {
  const screens: ScreenDef[] = [
    { id: "welcome", label: "Welcome", node: <WelcomeScreen />, next: "Get started" },
    { id: "year", label: "Year", node: <YearScreen /> },
    { id: "about", label: "About you", node: <AboutScreen /> },
    { id: "income-types", label: "Your money", node: <IncomeTypesScreen /> },
  ];

  if (flow.hasSalary) screens.push({ id: "salary", label: "Salary", node: <SalaryScreen /> });
  if (flow.hasHouse) screens.push({ id: "property", label: "Property", node: <PropertyScreen /> });
  if (flow.hasInvestments)
    screens.push({ id: "investments", label: "Sales", node: <InvestmentsScreen /> });
  if (flow.hasBusiness)
    screens.push({ id: "business", label: "Business", node: <BusinessScreen /> });
  if (flow.hasOtherInterest)
    screens.push({ id: "interest", label: "Interest", node: <InterestScreen /> });

  screens.push({ id: "deductions", label: "Tax-saving", node: <DeductionsScreen /> });
  screens.push({ id: "taxes-paid", label: "Tax paid", node: <TaxesPaidScreen /> });
  screens.push({ id: "result", label: "Result", node: <ResultScreen />, next: "See next steps" });
  screens.push({ id: "done", label: "Done", node: <DoneScreen /> });

  return screens;
}
