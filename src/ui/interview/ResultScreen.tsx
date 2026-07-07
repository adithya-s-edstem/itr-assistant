import { useEffect, useMemo, useRef, useState } from "react";
import { useReturnStore } from "../../store/store";
import { computeReturn, type RegimeComputation } from "../../engine/computeReturn";
import { formatINR } from "../format";

/** Count a number up to its target, unless the user prefers reduced motion. */
function useCountUp(target: number, durationMs = 900): number {
  const [value, setValue] = useState(target);
  const raf = useRef(0);
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || target === 0) {
      setValue(target);
      return;
    }
    const start = performance.now();
    const from = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(from + (target - from) * eased));
      if (t < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [target, durationMs]);
  return value;
}

function DetailRow({
  label,
  oldV,
  newV,
  strong,
}: {
  label: string;
  oldV: number;
  newV: number;
  strong?: boolean;
}) {
  return (
    <tr className={strong ? "row-strong" : ""}>
      <td>{label}</td>
      <td className="num">{formatINR(oldV)}</td>
      <td className="num">{formatINR(newV)}</td>
    </tr>
  );
}

export function ResultScreen() {
  const ret = useReturnStore((s) => s.ret);
  const comp = useMemo(() => computeReturn(ret), [ret]);
  const rec: RegimeComputation = comp[comp.recommended];

  const isRefund = rec.refund > 0;
  const headlineAmount = isRefund ? rec.refund : rec.balancePayable;
  const animated = useCountUp(headlineAmount);

  const o = comp.old;
  const n = comp.new;

  // Capital losses unabsorbed this year carry to future years. Set-off is
  // rate-driven and regime-independent, so both regimes report the same figure.
  const cf = rec.capitalGains.carryForward;
  const carryForwardTotal = cf.shortTerm + cf.longTerm;

  return (
    <div className="step result-step">
      <p className="eyebrow center">Here's where you stand</p>

      <div className={`receipt ${isRefund ? "refund" : "owe"}`}>
        <span className="receipt-label">
          {headlineAmount === 0
            ? "You're all square"
            : isRefund
              ? "You'll get back"
              : "You still owe"}
        </span>
        <span className="receipt-amount">{formatINR(animated)}</span>
        <span className="receipt-note">
          Based on the {comp.recommended === "new" ? "new" : "old"} tax option — the better one for
          you.
        </span>
      </div>

      {comp.savings > 0 && (
        <p className="savings-line">
          The <strong>{comp.recommended === "new" ? "new" : "old"}</strong> tax option saves you{" "}
          <strong>{formatINR(comp.savings)}</strong> compared with the other.
        </p>
      )}

      <div className="regime-cards">
        <div className={`regime-card ${comp.recommended === "new" ? "win" : ""}`}>
          <span className="regime-name">New tax option</span>
          <span className="regime-total">{formatINR(n.tax.totalLiability)}</span>
          <span className="muted small">
            total tax {comp.recommended === "new" && "· recommended"}
          </span>
        </div>
        <div className={`regime-card ${comp.recommended === "old" ? "win" : ""}`}>
          <span className="regime-name">Old tax option</span>
          <span className="regime-total">{formatINR(o.tax.totalLiability)}</span>
          <span className="muted small">
            total tax {comp.recommended === "old" && "· recommended"}
          </span>
        </div>
      </div>

      <details className="breakdown">
        <summary>Show the detailed breakdown</summary>
        <table className="compare">
          <thead>
            <tr>
              <th></th>
              <th className={comp.recommended === "old" ? "win" : ""}>Old option</th>
              <th className={comp.recommended === "new" ? "win" : ""}>New option</th>
            </tr>
          </thead>
          <tbody>
            <DetailRow label="Salary" oldV={o.income.salary} newV={n.income.salary} />
            <DetailRow
              label="Rent / property"
              oldV={o.income.houseProperty}
              newV={n.income.houseProperty}
            />
            <DetailRow label="Business" oldV={o.income.business} newV={n.income.business} />
            <DetailRow
              label="Interest & dividends"
              oldV={o.income.otherSources}
              newV={n.income.otherSources}
            />
            <DetailRow
              label="Tax-saving deductions"
              oldV={o.income.chapterVIA}
              newV={n.income.chapterVIA}
            />
            <DetailRow
              label="Profit from sales (taxable)"
              oldV={o.income.capitalGainsTaxable}
              newV={n.income.capitalGainsTaxable}
            />
            <DetailRow
              label="Total income"
              oldV={o.income.totalIncome}
              newV={n.income.totalIncome}
              strong
            />
            <DetailRow label="Tax on income" oldV={o.tax.slabTax} newV={n.tax.slabTax} />
            <DetailRow
              label="Tax on sales"
              oldV={o.tax.capitalGainsTax}
              newV={n.tax.capitalGainsTax}
            />
            <DetailRow label="Low-income rebate" oldV={-o.tax.rebate87A} newV={-n.tax.rebate87A} />
            <DetailRow
              label="Surcharge (high incomes)"
              oldV={o.tax.surcharge}
              newV={n.tax.surcharge}
            />
            <DetailRow label="Health & education cess (4%)" oldV={o.tax.cess} newV={n.tax.cess} />
            <DetailRow
              label="Total tax"
              oldV={o.tax.totalLiability}
              newV={n.tax.totalLiability}
              strong
            />
            <DetailRow label="Already paid" oldV={o.taxesPaid} newV={n.taxesPaid} />
            <DetailRow
              label="Still to pay"
              oldV={o.balancePayable}
              newV={n.balancePayable}
              strong
            />
            <DetailRow label="Refund" oldV={o.refund} newV={n.refund} />
          </tbody>
        </table>
      </details>

      {carryForwardTotal > 0 && (
        <p className="savings-line">
          You have capital losses to carry forward to future years:{" "}
          {cf.shortTerm > 0 && <strong>{formatINR(cf.shortTerm)}</strong>}
          {cf.shortTerm > 0 && " short-term"}
          {cf.shortTerm > 0 && cf.longTerm > 0 && " and "}
          {cf.longTerm > 0 && <strong>{formatINR(cf.longTerm)}</strong>}
          {cf.longTerm > 0 && " long-term"}. Keep a record — you can set these off against capital
          gains for up to eight years.
        </p>
      )}
    </div>
  );
}
