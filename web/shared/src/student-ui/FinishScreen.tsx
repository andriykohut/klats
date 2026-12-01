import {
  animate,
  motion,
  useMotionValue,
  useReducedMotionConfig,
  useTransform,
} from "motion/react";
import { useEffect } from "react";
import type { Explanation, FinishResult } from "../generated/wire";
import { gradeFill, gradeText } from "../grades";
import { m } from "../paraglide/messages.js";
import { RichView } from "../rich/RichView";
import { countUp, popIn, sheet } from "./motion";
import "./student-ui.css";
import "./FinishScreen.css";

/** The check and the cross, on a 24×24 grid. */
const CHECK = "M5 12.5l4.5 4.5L19 7.5";
const CROSS = "M6 6l12 12M18 6L6 18";

/**
 * The finish sheet. With a result, the grade counts up inside a ring that
 * fills to the grade's share of its scale (see {@link gradeFill}), beside how
 * many answers were correct. On the pass/fail scale the ring holds a check and
 * is full for a pass, or a cross and empty for a fail, with the word under it.
 * With a pending result (a written answer waits for the teacher) the ring
 * shows «?» and the sheet says the teacher will give the grade; the grade
 * counts up when a result without pending replaces it. With `null` (answers still waiting to
 * sync, so the server has not graded them) it shows a waiting ring and says
 * the grade will follow, and never a grade. A grade or a pending note that
 * arrives later is announced politely to screen readers. With `timeUp` the
 * title is «Час вийшов» instead of «Тест завершено». With `askTeacher` and no
 * result, it says the work is saved and asks the student to call the teacher
 * instead of waiting for the grade.
 *
 * The result's `show` is the test's reveal setting. With "mistakes", the
 * numbers of the questions not answered correctly sit under the counts,
 * pending or not, and «Без помилок» stands there once none are left and
 * nothing is pending. With "nothing", the ring stays unfilled, so it shows no share of
 * any scale, and holds a check; the sheet says only that the result went to
 * the teacher.
 *
 * "explanations" shows what "mistakes" does, then the result's explanations:
 * each question's number, how it was answered, its text and its explanation.
 * The ring then stands at the top while they scroll. Until the result brings
 * them, `later` in it shows a line that they will come. Their arrival is
 * announced politely, without reading them out.
 */
export function FinishScreen({
  result,
  timeUp,
  askTeacher,
}: {
  result: FinishResult | null;
  timeUp?: boolean;
  askTeacher?: boolean;
}) {
  const reduced = useReducedMotionConfig();
  const grade = useMotionValue(0);
  const shown = useTransform(grade, Math.round);
  const sent = result?.show === "nothing";
  const graded = result && !result.pending && !sent ? result : null;
  const target = graded?.grade;
  const scale = graded?.scale;
  const verdict = graded && scale === "pass" ? graded.grade === 1 : null;

  useEffect(() => {
    if (target === undefined) return;
    if (reduced) {
      grade.set(target);
      return;
    }
    const run = animate(grade, target, countUp(false));
    return () => run.stop();
  }, [grade, target, reduced]);

  const gradeName = graded ? gradeText(graded.scale, graded.grade) : "";
  // A pass/fail ring is named by the word under it.
  const ringName =
    verdict === null ? m.finish_grade({ grade: gradeName }) : gradeName;
  let mistakes: string | null = null;
  if (result?.show === "mistakes" || result?.show === "explanations") {
    const wrong = result.wrong ?? [];
    if (wrong.length > 0) mistakes = m.finish_wrong({ list: wrong.join(", ") });
    else if (!result.pending) mistakes = m.finish_no_wrong();
  }
  const announce = graded
    ? `${ringName}. ${m.finish_correct(graded)}`
    : result && (sent ? m.finish_sent() : m.finish_pending());

  const explanations = result?.explanations ?? [];
  const list = explanations.length > 0;

  return (
    <motion.section
      className={`k-sheet k-finish${list ? " k-finish-list" : ""}`}
      {...sheet(reduced)}
    >
      <p className="k-sr-only" role="status">
        {mistakes ? `${announce}. ${mistakes}` : announce}
      </p>
      <p className="k-sr-only" role="status">
        {list ? m.finish_explanations() : result?.later && m.finish_later()}
      </p>
      <div className="k-finish-ring">
        <div
          className="k-ring"
          role="img"
          aria-label={graded ? ringName : undefined}
          aria-hidden={graded ? undefined : true}
        >
          <svg viewBox="0 0 240 240" aria-hidden="true">
            <circle className="k-ring-track" cx="120" cy="120" r="100" />
            {graded ? (
              <motion.circle
                className="k-ring-fill"
                cx="120"
                cy="120"
                r="100"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: gradeFill(graded.scale, graded.grade) }}
                transition={countUp(reduced)}
              />
            ) : (
              !result && (
                <circle
                  className="k-ring-wait"
                  cx="120"
                  cy="120"
                  r="100"
                  pathLength={1}
                />
              )
            )}
          </svg>
          {result && (
            <div className="k-ring-label">
              {verdict !== null || sent ? (
                <svg
                  className="k-verdict-icon"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d={verdict === false ? CROSS : CHECK} />
                </svg>
              ) : (
                <span className="k-grade" data-scale={scale}>
                  {graded ? <motion.span>{shown}</motion.span> : "?"}
                  {scale === "percent" && "%"}
                </span>
              )}
              {scale === "points12" && (
                <span className="k-grade-of">{m.of_total({ total: 12 })}</span>
              )}
            </div>
          )}
        </div>
        {verdict !== null && <p className="k-verdict">{gradeName}</p>}
      </div>
      {/* Focusable, so the keyboard can scroll it. */}
      <div className="k-finish-body" tabIndex={list ? 0 : undefined}>
        <h2 className="k-finish-title">
          {timeUp ? m.finish_time_up() : m.finish_title()}
        </h2>
        {result?.pending && (
          <p className="k-finish-note">{m.finish_pending()}</p>
        )}
        <div className="k-finish-chips">
          {graded ? (
            <>
              <motion.span className="k-fchip" {...popIn(0.9, reduced)}>
                {m.finish_correct({
                  correct: graded.correct,
                  total: graded.total,
                })}
              </motion.span>
              <motion.span className="k-fchip" {...popIn(0.99, reduced)}>
                <i className="k-dot k-dot-ok" />
                {m.finish_sent()}
              </motion.span>
            </>
          ) : result ? (
            <motion.span className="k-fchip" {...popIn(0.9, reduced)}>
              <i className="k-dot k-dot-ok" />
              {m.finish_sent()}
            </motion.span>
          ) : (
            <motion.span className="k-fchip" {...popIn(0.9, reduced)}>
              <i className="k-dot" />
              {askTeacher ? m.finish_ask_teacher() : m.finish_waiting()}
            </motion.span>
          )}
        </div>
        {mistakes && (
          <motion.p className="k-finish-wrong" {...popIn(1.08, reduced)}>
            {mistakes}
          </motion.p>
        )}
        {result?.later && (
          <motion.p className="k-finish-note" {...popIn(1.17, reduced)}>
            {m.finish_later()}
          </motion.p>
        )}
        {list && (
          <ul className="k-expl" aria-label={m.finish_explanations()}>
            {explanations.map((e) => (
              <Entry key={e.number} explanation={e} />
            ))}
          </ul>
        )}
      </div>
    </motion.section>
  );
}

function Entry({ explanation: e }: { explanation: Explanation }) {
  return (
    <li>
      <h3 className="k-expl-head">
        {m.finish_question({ number: e.number })}
        {e.mark === "right" && (
          <Mark className="k-mark-right" path={CHECK} text={m.finish_right()} />
        )}
        {e.mark === "wrong" && (
          <Mark
            className="k-mark-wrong"
            path={CROSS}
            text={m.finish_mark_wrong()}
          />
        )}
      </h3>
      <div className="k-expl-question">
        <RichView doc={e.text} />
      </div>
      <div className="k-expl-text">
        <RichView doc={e.content} />
      </div>
    </li>
  );
}

function Mark(props: { className: string; path: string; text: string }) {
  return (
    <span className={`k-mark ${props.className}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={props.path} />
      </svg>
      {props.text}
    </span>
  );
}
