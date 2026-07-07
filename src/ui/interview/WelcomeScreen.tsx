import { Screen } from "../components";

export function WelcomeScreen() {
  return (
    <Screen
      eyebrow="Income tax, made simple"
      title="Let's sort out your taxes together."
      intro={
        <p>
          Answer a few plain questions — no tax knowledge needed. We'll work out how much tax you
          owe (or get back), pick the right option for you, and prepare the file you upload to the
          government portal.
        </p>
      }
    >
      <ul className="welcome-points">
        <li>
          <span aria-hidden>🔒</span> Everything stays on your device. Nothing is sent anywhere.
        </li>
        <li>
          <span aria-hidden>🧭</span> We explain every question in everyday words.
        </li>
        <li>
          <span aria-hidden>💸</span> We compare both tax options and pick the cheaper one for you.
        </li>
      </ul>
      <p className="muted small">Takes about 5 minutes. You can go back and change anything.</p>
    </Screen>
  );
}
