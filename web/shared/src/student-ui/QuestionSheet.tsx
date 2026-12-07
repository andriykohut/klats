import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Answer } from "../generated/testfmt";
import type { StudentQuestion } from "../generated/wire";
import { m } from "../paraglide/messages.js";
import type { MessagePart } from "../paraglide/runtime.js";
import { chipText } from "../questionTypes";
import { type RichDoc, RichView } from "../rich/RichView";
import { AnswerArea } from "./answers/AnswerArea";
import { BADGE_LETTERS } from "./badges";
import { ExplanationPanel, HintButton, HintPanel } from "./Hint";
import { countBelow } from "./layout";
import { Mark, type MarkKind } from "./Mark";
import { popIn, sheet } from "./motion";
import "./student-ui.css";
import "./QuestionSheet.css";

/**
 * What a check of the question (see `TakeTest` in the student app) brought:
 * "done" with the mark and the question's explanation, when it has one;
 * "offline" when the check found no connection; "loading" while the reply to
 * an earlier check is fetched again.
 */
export type Checked =
  | { state: "done"; mark: MarkKind; explanation?: RichDoc }
  | { state: "offline" }
  | { state: "loading" };

export interface QuestionSheetProps {
  /** Question number, from 1. */
  number: number;
  total: number;
  question: StudentQuestion;
  answer?: Answer;
  /** Called with the whole new answer. Left out where nothing can be answered. */
  onChange?: (answer: Answer) => void;
  readOnly?: boolean;
  /**
   * Called when the student presses «Підказка» of a hint not opened yet;
   * resolves to false when it could not be fetched. Left out where hints do
   * not open.
   */
  onHint?: () => Promise<boolean>;
  /** What sits at the sheet's top right, over the question, such as the test's `Timer`. */
  timer?: ReactNode;
  /** Set once the question was checked; the caller locks the answers with `readOnly`. */
  checked?: Checked;
  /** Buttons for the sheet's footer, such as Skip and Next. */
  children?: ReactNode;
}

/**
 * One question on the white sheet: its number, the chip that says how to
 * answer, the pill that opens its hint, the text, the opened hint and the
 * answer area of the question's type (see {@link AnswerArea}). A checked
 * question has its mark beside the chip, in place of the hint's pill, and its
 * explanation under the text, or a line saying the result comes at the end
 * when the check found no connection; the footer then names only Enter.
 *
 * What overflows scrolls while the footer stays in place, with a fade and a
 * «Ще N відповіді нижче» button over the cut edge until the last element
 * marked `data-more-item` is in view. Pressing the button scrolls on by most
 * of the view left below an element marked `data-pinned`, which stays at the
 * top, and keeps focus on the first element it revealed. Key presses are the
 * caller's to handle; for single and multiple choice the footer names the
 * keys.
 */
export function QuestionSheet(props: QuestionSheetProps) {
  const { number, total, question, checked } = props;
  const reduced = useReducedMotionConfig();
  const textId = useId();
  const chipId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  // The first item the cue revealed, which takes focus if the cue goes away.
  const revealed = useRef<HTMLElement | null>(null);
  // Tile density belongs to the answer area of one type: another type starts at 0.
  const [stepped, setStepped] = useState({ type: question.type, density: 0 });
  const density = stepped.type === question.type ? stepped.density : 0;
  const setDensity = useCallback(
    (next: number) => setStepped({ type: question.type, density: next }),
    [question.type],
  );
  const [below, setBelow] = useState(0);
  const behavior = reduced ? "auto" : "smooth";

  // Pressing the cue can scroll it out of existence; keep focus off the body.
  useLayoutEffect(() => {
    const item = revealed.current;
    if (below > 0 || !item) return;
    revealed.current = null;
    if (moreRef.current?.contains(document.activeElement)) {
      item.querySelector("input")?.focus({ preventScroll: true });
    }
  }, [below]);

  useEffect(() => {
    const scroller = scrollRef.current;
    const body = bodyRef.current;
    if (!scroller || !body) return;
    const update = () => setBelow(itemsBelow(scroller).length);
    // The body changes size when the answer area refits or a picture loads.
    const ro = new ResizeObserver(update);
    ro.observe(scroller);
    ro.observe(body);
    scroller.addEventListener("scroll", update, { passive: true });
    return () => {
      ro.disconnect();
      scroller.removeEventListener("scroll", update);
    };
  }, []);

  const keys =
    question.type === "single" || question.type === "multi"
      ? Math.min(question.options.length, BADGE_LETTERS.length)
      : 0;

  return (
    <motion.section
      className="k-sheet"
      data-density={density || undefined}
      data-timed={props.timer ? true : undefined}
      {...sheet(reduced)}
    >
      <div className="k-sheet-main">
        <div className="k-sheet-scroll" ref={scrollRef}>
          <div className="k-count">
            <div className={number >= 10 ? "k-num k-num-small" : "k-num"}>
              {number}
            </div>
            <div className="k-of">{m.of_total({ total })}</div>
          </div>
          <div className="k-sheet-body" ref={bodyRef}>
            <div className="k-chiprow">
              <span className="k-chip" id={chipId}>
                {chipText(question.type)}
              </span>
              {question.hint && !question.hint.content && !checked && (
                <HintButton onOpen={props.onHint} disabled={props.readOnly} />
              )}
              <span aria-live="polite">
                {checked?.state === "done" && <Mark kind={checked.mark} />}
              </span>
            </div>
            <div className="k-qtext" id={textId}>
              <RichView doc={question.text} />
            </div>
            {question.hint && (
              <div aria-live="polite">
                {question.hint.content && (
                  <HintPanel doc={question.hint.content as RichDoc} />
                )}
              </div>
            )}
            <div aria-live="polite">
              {checked?.state === "done" && checked.explanation && (
                <ExplanationPanel doc={checked.explanation} />
              )}
              {checked?.state === "offline" && (
                <p className="k-check-offline">{m.check_offline()}</p>
              )}
            </div>
            <AnswerArea
              question={question}
              answer={props.answer}
              onChange={props.onChange}
              readOnly={props.readOnly}
              labelledBy={textId}
              describedBy={chipId}
              density={density}
              onDensity={setDensity}
            />
          </div>
        </div>
        {props.timer && <div className="k-sheet-timer">{props.timer}</div>}
        <div
          className="k-more"
          ref={moreRef}
          data-show={below > 0 || undefined}
          // A leaving button must not take focus while it fades out.
          inert={below === 0 || undefined}
        >
          <AnimatePresence>
            {below > 0 && (
              <motion.button
                type="button"
                className="k-more-button"
                onClick={() => {
                  const scroller = scrollRef.current;
                  if (!scroller) return;
                  revealed.current = itemsBelow(scroller)[0] ?? null;
                  const pinned =
                    scroller.querySelector<HTMLElement>("[data-pinned]")
                      ?.offsetHeight ?? 0;
                  scroller.scrollBy({
                    top: (scroller.clientHeight - pinned) * 0.8,
                    behavior,
                  });
                }}
                {...popIn(0, reduced)}
                exit={{ opacity: 0, y: "20%" }}
              >
                {m.answers_below({ count: below })}
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 9.5l6 6 6-6" />
                </svg>
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </div>
      <div className="k-sheet-foot">
        {checked && (
          <div className="k-keys">{withKbd(m.keys_next.parts())}</div>
        )}
        {!checked && keys > 0 && (
          <div className="k-keys">
            {withKbd(
              m.keys_hint.parts({
                letters: `${BADGE_LETTERS[0]}–${BADGE_LETTERS[keys - 1]}`,
                digits: `1–${keys}`,
              }),
            )}
          </div>
        )}
        <div className="k-actions">{props.children}</div>
      </div>
    </motion.section>
  );
}

/** Renders message parts, turning each {#kbd}…{/kbd} span into a key cap. */
function withKbd(parts: MessagePart[]): ReactNode[] {
  const out: ReactNode[] = [];
  let key: string | null = null;
  parts.forEach((part, i) => {
    if (part.type === "markup-start") key = "";
    else if (part.type === "markup-end") {
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a translated message never reorder
      out.push(<kbd key={i}>{key}</kbd>);
      key = null;
    } else if (part.type === "text") {
      if (key === null) out.push(part.value);
      else key += part.value;
    }
  });
  return out;
}

/** Returns the `data-more-item` elements that are not fully in the visible part of `scroller`. */
function itemsBelow(scroller: HTMLElement): HTMLElement[] {
  const items = Array.from(
    scroller.querySelectorAll<HTMLElement>("[data-more-item]"),
  );
  // Layout offsets, not client rects, so the sheet's entry rotation can't skew them.
  const bottoms = items.map((item) => {
    let bottom = item.offsetHeight;
    for (
      let n: HTMLElement | null = item;
      n && n !== scroller;
      n = n.offsetParent as HTMLElement | null
    ) {
      bottom += n.offsetTop;
    }
    return bottom;
  });
  const visibleBottom = scroller.scrollTop + scroller.clientHeight;
  const first = bottoms.length - countBelow(bottoms, visibleBottom);
  return items.slice(first);
}
