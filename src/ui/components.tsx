import type { ReactNode } from "react";
import { formatINR } from "./format";

/* ------------------------------------------------------------------ *
 * Interview kit — plain-language building blocks for the one-question
 * -at-a-time flow. No tax jargon lives in these primitives; screens
 * pass in everyday wording.
 * ------------------------------------------------------------------ */

interface ScreenProps {
  /** Small section label above the question, e.g. "Your salary". */
  eyebrow?: string;
  /** The main question, in plain words. */
  title: string;
  /** Optional one or two lines of reassuring context under the title. */
  intro?: ReactNode;
  children: ReactNode;
}

/** Centered single-question layout. Navigation lives in the app shell. */
export function Screen({ eyebrow, title, intro, children }: ScreenProps) {
  return (
    <section className="screen">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2 className="question">{title}</h2>
      {intro && <div className="intro">{intro}</div>}
      <div className="screen-body">{children}</div>
    </section>
  );
}

interface ExplainerProps {
  /** The trigger text, e.g. "Where do I find this?". */
  label?: string;
  children: ReactNode;
}

/** A quiet, collapsible help note. The technical term can live in here. */
export function Explainer({ label = "What's this?", children }: ExplainerProps) {
  return (
    <details className="explainer">
      <summary>{label}</summary>
      <div className="explainer-body">{children}</div>
    </details>
  );
}

interface FieldProps {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}

export function Field({ label, hint, children }: FieldProps) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

interface MoneyInputProps {
  label: string;
  hint?: ReactNode;
  value: number;
  autoFocus?: boolean;
  onChange: (value: number) => void;
}

/** A rupee amount input that echoes the value in Indian format as you type. */
export function MoneyInput({ label, hint, value, autoFocus, onChange }: MoneyInputProps) {
  return (
    <Field label={label} hint={hint}>
      <div className="money-input">
        <span className="rupee">₹</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          autoFocus={autoFocus}
          value={value === 0 ? "" : value}
          placeholder="0"
          onChange={(e) => onChange(Number(e.target.value) || 0)}
        />
      </div>
      {value > 0 && <span className="money-echo">{formatINR(value)}</span>}
    </Field>
  );
}

interface TextInputProps {
  label: string;
  hint?: ReactNode;
  value: string;
  placeholder?: string;
  type?: string;
  autoFocus?: boolean;
  onChange: (value: string) => void;
}

export function TextInput({
  label,
  hint,
  value,
  placeholder,
  type = "text",
  autoFocus,
  onChange,
}: TextInputProps) {
  return (
    <Field label={label} hint={hint}>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

interface YesNoProps {
  value: boolean | undefined;
  yesLabel?: string;
  noLabel?: string;
  onChange: (value: boolean) => void;
}

/** Two large tappable options for a yes/no gate. */
export function YesNo({ value, yesLabel = "Yes", noLabel = "No", onChange }: YesNoProps) {
  return (
    <div className="choice-row">
      <button
        type="button"
        className={`choice-btn ${value === true ? "selected" : ""}`}
        aria-pressed={value === true}
        onClick={() => onChange(true)}
      >
        {yesLabel}
      </button>
      <button
        type="button"
        className={`choice-btn ${value === false ? "selected" : ""}`}
        aria-pressed={value === false}
        onClick={() => onChange(false)}
      >
        {noLabel}
      </button>
    </div>
  );
}

export interface Choice<T extends string> {
  value: T;
  label: string;
  hint?: string;
  emoji?: string;
}

interface ChoiceCardsProps<T extends string> {
  options: Choice<T>[];
  /** Selected values (single-element array when not multiple). */
  selected: T[];
  multiple?: boolean;
  onToggle: (value: T) => void;
}

/** A grid of large selectable cards, used for gates and pickers. */
export function ChoiceCards<T extends string>({
  options,
  selected,
  multiple,
  onToggle,
}: ChoiceCardsProps<T>) {
  return (
    <div className="choice-cards">
      {options.map((o) => {
        const isSel = selected.includes(o.value);
        return (
          <button
            type="button"
            key={o.value}
            className={`choice-card ${isSel ? "selected" : ""}`}
            aria-pressed={isSel}
            role={multiple ? "checkbox" : "radio"}
            aria-checked={isSel}
            onClick={() => onToggle(o.value)}
          >
            {o.emoji && (
              <span className="choice-emoji" aria-hidden>
                {o.emoji}
              </span>
            )}
            <span className="choice-text">
              <span className="choice-label">{o.label}</span>
              {o.hint && <span className="choice-hint">{o.hint}</span>}
            </span>
            {multiple && (
              <span className="choice-check" aria-hidden>
                {isSel ? "✓" : ""}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Calm progress indicator: fraction is 0..1. */
export function ProgressBar({ fraction }: { fraction: number }) {
  const pct = Math.round(Math.max(0, Math.min(1, fraction)) * 100);
  return (
    <div
      className="progress"
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="progress-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}
