import type { Question } from "@klats/shared/generated/testfmt.ts";
import { m } from "@klats/shared/paraglide/messages.js";
import { getLocale } from "@klats/shared/paraglide/runtime.js";
import { useId, useState } from "react";
import { Button, Group } from "react-aria-components";
import { cooldown } from "../../../cooldown";
import { Icon } from "../../../ui/icons";
import { formatPoints } from "../../live/journal";
import { HINT_STEP, textDoc } from "../model";
import { RichField } from "../RichField";
import type { RemoveItem } from "./ItemList";

type Part = "hint" | "explanation";

/**
 * A question's hint, with what it costs, and its explanation: a button that
 * adds each, and then a formatted field with a ✕. Removing goes through
 * `onRemoveItem`, so an undo brings the text and the cost back. The cost goes
 * up to the question's points. The caption of the explanation says when
 * students see it, after the test's settings `reveal` and `explain`.
 */
export function Extras(props: {
  question: Question;
  reveal: string;
  explain: string;
  onChange: (fn: (q: Question) => Question) => void;
  onRemoveItem: RemoveItem;
}) {
  const { question: q, onChange } = props;
  const { hint, explanation } = q;
  const costLabel = useId();
  // The part added or removed last: its field, or its button, takes focus.
  const [last, setLast] = useState<Part | null>(null);
  // Once the hint goes, the ✕ of the explanation takes the place of its ✕.
  const [mayRemove] = useState(() => cooldown());

  const add = (part: Part) => {
    setLast(part);
    onChange((x) =>
      part === "hint"
        ? { ...x, hint: { content: textDoc(""), cost: HINT_STEP } }
        : { ...x, explanation: textDoc("") },
    );
  };
  const remove = (part: Part) => {
    if (!mayRemove()) return;
    setLast(part);
    props.onRemoveItem(
      part === "hint"
        ? m.builder_hint_removed()
        : m.builder_explanation_removed(),
      () => onChange((x) => ({ ...x, [part]: undefined })),
      () => onChange((x) => ({ ...x, [part]: x[part] ?? q[part] })),
    );
  };
  const addCost = (d: number) =>
    onChange((x) => {
      if (!x.hint) return x;
      const cost = Math.min(x.points, Math.max(0, x.hint.cost + d));
      return { ...x, hint: { ...x.hint, cost } };
    });

  let seen = m.builder_explanation_hidden;
  if (props.reveal === "explanations") {
    seen =
      props.explain === "finish"
        ? m.builder_explanation_finish
        : props.explain === "answer"
          ? m.builder_explanation_answer
          : m.builder_explanation_end;
  }

  return (
    <>
      {hint && (
        <>
          <div className="b-lbl b-extra">
            {m.builder_add_hint()}
            <em>{m.builder_hint_note()}</em>
            <span id={costLabel}>{m.builder_hint_cost()}</span>
            <Group className="b-pts" aria-labelledby={costLabel}>
              <Button
                aria-label={m.builder_hint_cost_less()}
                isDisabled={hint.cost <= 0}
                onPress={() => addCost(-HINT_STEP)}
              >
                <Icon name="minus" />
              </Button>
              <span aria-live="polite">
                {formatPoints(hint.cost, getLocale())}
              </span>
              <Button
                aria-label={m.builder_hint_cost_more()}
                isDisabled={hint.cost >= q.points}
                onPress={() => addCost(HINT_STEP)}
              >
                <Icon name="plus" />
              </Button>
            </Group>
            <Remove
              label={m.builder_hint_remove()}
              onPress={() => remove("hint")}
            />
          </div>
          <RichField
            value={hint.content}
            onChange={(content) =>
              onChange((x) => ({
                ...x,
                hint: x.hint && { ...x.hint, content },
              }))
            }
            label={m.builder_add_hint()}
            placeholder={m.builder_hint_placeholder()}
            focus={last === "hint" ? 1 : 0}
          />
        </>
      )}
      {explanation && (
        <>
          <div className="b-lbl b-extra">
            {m.builder_add_explanation()}
            <em>{seen()}</em>
            <Remove
              label={m.builder_explanation_remove()}
              onPress={() => remove("explanation")}
            />
          </div>
          <RichField
            value={explanation}
            onChange={(doc) => onChange((x) => ({ ...x, explanation: doc }))}
            label={m.builder_add_explanation()}
            placeholder={m.builder_explanation_placeholder()}
            focus={last === "explanation" ? 1 : 0}
          />
        </>
      )}
      {(!hint || !explanation) && (
        <div className="b-extra-add">
          {!hint && (
            <Add
              text={m.builder_add_hint()}
              autoFocus={last === "hint"}
              onPress={() => add("hint")}
            />
          )}
          {!explanation && (
            <Add
              text={m.builder_add_explanation()}
              autoFocus={last === "explanation"}
              onPress={() => add("explanation")}
            />
          )}
        </div>
      )}
    </>
  );
}

function Add(props: { text: string; autoFocus: boolean; onPress: () => void }) {
  return (
    <Button
      className="t-btn b-add-opt"
      data-variant="dashed"
      autoFocus={props.autoFocus}
      onPress={props.onPress}
    >
      <Icon name="plus" />
      {props.text}
    </Button>
  );
}

function Remove(props: { label: string; onPress: () => void }) {
  return (
    <Button
      className="t-icon-btn b-opt-del"
      data-variant="danger"
      aria-label={props.label}
      onPress={props.onPress}
    >
      <Icon name="close" />
    </Button>
  );
}
