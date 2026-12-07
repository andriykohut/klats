import { m } from "../paraglide/messages.js";
import "./Mark.css";

/** The check and the cross, on a 24×24 grid. */
export const CHECK = "M5 12.5l4.5 4.5L19 7.5";
export const CROSS = "M6 6l12 12M18 6L6 18";

/**
 * How a question was answered: "right" in full, "wrong" (or partly right),
 * "none" when it got no answer, or "pending" for a written answer the
 * teacher has yet to grade.
 */
export type MarkKind = "right" | "wrong" | "none" | "pending";

/**
 * A pill that says how a question was answered: «✓ Правильно» in green,
 * «✗ Неправильно» or «✗ Без відповіді» in the wrong colour, or «Перевірить
 * учитель» on the palette's soft colour.
 */
export function Mark({ kind }: { kind: MarkKind }) {
  if (kind === "pending") {
    return <span className="k-mark k-mark-pending">{m.check_pending()}</span>;
  }
  const right = kind === "right";
  return (
    <span className={right ? "k-mark k-mark-right" : "k-mark k-mark-wrong"}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={right ? CHECK : CROSS} />
      </svg>
      {right
        ? m.finish_right()
        : kind === "none"
          ? m.check_none()
          : m.finish_mark_wrong()}
    </span>
  );
}
