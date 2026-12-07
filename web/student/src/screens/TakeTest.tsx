import { hasAnswer, isAnswered } from "@klats/shared/answers.ts";
import type { Answer } from "@klats/shared/generated/testfmt.ts";
import type {
  CheckResponse,
  StudentTest,
} from "@klats/shared/generated/wire.ts";
import { m } from "@klats/shared/paraglide/messages.js";
import type { RichDoc } from "@klats/shared/rich/RichView.tsx";
import type { MarkKind } from "@klats/shared/student-ui/Mark.tsx";
import {
  type Checked,
  QuestionSheet,
} from "@klats/shared/student-ui/QuestionSheet.tsx";
import { useIsPresent } from "motion/react";
import { type ReactNode, useEffect, useState } from "react";
import { keyToOption } from "../input/keyboard";
import { AskHint } from "./AskHint";

/**
 * One question of the test on its sheet, with Skip and Next (Finish on the
 * last question, which leads to the review). Next waits for an answer; Skip
 * never does. For single and multiple choice, keys pick answers (see
 * {@link keyToOption}). Enter means Next, except while a text field other than
 * a one-line answer field (marked `data-enter-next`) or the question grid has
 * focus. `timer` sits at the sheet's top right; `readOnly` locks the answers.
 * A hint that costs points asks before `onHint` opens it.
 *
 * In a test with feedback, Skip and Next first lock the answers and wait for
 * `onCheck`; the sheet then shows the mark and explanation from `check` (or,
 * when `onCheck` resolves false, a line that the result comes at the end),
 * and a single Next, Finish on the last question, goes on. `check` is the
 * server's reply once the question is checked, and null for one checked
 * before the test loaded, whose reply the sheet asks `onCheck` for again.
 */
export function TakeTest({
  test,
  index,
  answers,
  check,
  onAnswer,
  onHint,
  onCheck,
  onGo,
  onReview,
  readOnly,
  timer,
}: {
  test: StudentTest;
  index: number;
  answers: Record<string, Answer>;
  check?: CheckResponse | null;
  onAnswer: (questionId: string, answer: Answer) => void;
  onHint: (questionId: string) => Promise<boolean>;
  onCheck: (questionId: string) => Promise<boolean>;
  onGo: (index: number) => void;
  onReview: () => void;
  readOnly?: boolean;
  timer?: ReactNode;
}) {
  const q = test.questions[index];
  const multi = q.type === "multi";
  const keyed = multi || q.type === "single";
  const selected = answers[q.id]?.items ?? [];
  const answered = isAnswered(q, answers[q.id]);
  const last = index === test.questions.length - 1;
  const [busy, setBusy] = useState(false);
  // The check found no connection: the result waits for the end screen.
  const [offline, setOffline] = useState(false);
  const done = check !== undefined || offline;
  const locked = readOnly || busy || done;
  const goOn = () => (last ? onReview() : onGo(index + 1));
  const next = async () => {
    if (!test.feedback || done) return goOn();
    if (busy) return;
    setBusy(true);
    setOffline(!(await onCheck(q.id)));
    setBusy(false);
  };
  useEffect(() => {
    if (check === null) void onCheck(q.id);
  }, [check, onCheck, q.id]);
  // Takes the student's answer while the dialog asks about the hint.
  const [asked, setAsked] = useState<((open: boolean) => void) | null>(null);
  const openHint = async () => {
    if (q.hint?.paid) {
      const open = await new Promise<boolean>((done) => setAsked(() => done));
      setAsked(null);
      if (!open) return true;
    }
    return onHint(q.id);
  };
  // A sheet on its way out must not take keys meant for the next one.
  const present = useIsPresent();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!present || e.altKey || e.ctrlKey || e.metaKey) return;
      // A one-line answer field hands Enter on; any other field keeps it.
      const line =
        e.key === "Enter" &&
        !e.isComposing &&
        (e.target as Element).closest("[data-enter-next]");
      if (typing() && !line) return;
      if (e.key === "Enter") {
        const onButton = (e.target as Element).closest("button");
        if (onButton || e.repeat || !(answered || done)) return;
        e.preventDefault();
        void next();
        return;
      }
      const i = keyed && !locked ? keyToOption(e.key, q.options.length) : null;
      if (i === null) return;
      e.preventDefault();
      const id = q.options[i].id;
      if (!multi) onAnswer(q.id, { items: [id] });
      else if (selected.includes(id)) {
        onAnswer(q.id, { items: selected.filter((x) => x !== id) });
      } else onAnswer(q.id, { items: [...selected, id] });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  let checked: Checked | undefined;
  if (check) {
    const none = check.mark === "wrong" && !hasAnswer(answers[q.id]);
    const mark = none ? "none" : check.mark;
    checked = {
      state: "done",
      mark: mark as MarkKind,
      explanation: check.explanation as RichDoc | undefined,
    };
  } else if (check === null) checked = { state: "loading" };
  else if (offline) checked = { state: "offline" };

  return (
    <>
      <QuestionSheet
        number={index + 1}
        total={test.questions.length}
        question={q}
        answer={answers[q.id]}
        onChange={(a) => onAnswer(q.id, a)}
        readOnly={locked}
        onHint={openHint}
        timer={timer}
        checked={checked}
      >
        {done ? (
          <button
            type="button"
            className="s-btn"
            // The second click of a double-click on «Далі» lands here once
            // the reply is quick, and would skip the result unread.
            onClick={(e) => e.detail < 2 && next()}
          >
            <span>{last ? m.test_finish() : m.test_next()}</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              className="s-btn s-btn-quiet"
              aria-disabled={busy || undefined}
              onClick={next}
            >
              <span>{m.test_skip()}</span>
            </button>
            <button
              type="button"
              className="s-btn"
              disabled={!answered}
              aria-disabled={busy || undefined}
              onClick={next}
            >
              <span>
                {last && !test.feedback ? m.test_finish() : m.test_next()}
              </span>
            </button>
          </>
        )}
      </QuestionSheet>
      <AskHint isOpen={asked !== null} onAnswer={(open) => asked?.(open)} />
    </>
  );
}

/**
 * Whether the keys belong elsewhere: a field that takes text has focus, or a
 * popover or dialog marked `data-keys-off` is open (the question grid, a gap's
 * choice list, the question about a hint). Answer tiles are radio and checkbox inputs, so those do not count.
 */
function typing(): boolean {
  const el = document.activeElement;
  if (document.querySelector("[data-keys-off]")) return true;
  if (el instanceof HTMLInputElement) {
    return !["radio", "checkbox", "button", "submit"].includes(el.type);
  }
  return (
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement ||
    (el instanceof HTMLElement && el.isContentEditable)
  );
}
