import { useState } from "react";
import { m } from "../paraglide/messages.js";
import { type RichDoc, RichView } from "../rich/RichView";
import { BULB_PATH } from "./bulb";
import "./student-ui.css";
import "./Hint.css";

/**
 * The «Підказка» pill. Pressing it calls `onOpen` and ignores more presses
 * until that settles; on false it says beside the pill that there is no
 * connection, until the next press. Without `onOpen` pressing does nothing.
 */
export function HintButton({
  onOpen,
  disabled,
}: {
  onOpen?: () => Promise<boolean>;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const open = async () => {
    if (busy || !onOpen) return;
    setBusy(true);
    setFailed(false);
    setFailed(!(await onOpen()));
    setBusy(false);
  };
  return (
    <>
      <button
        type="button"
        className="k-hint-open"
        disabled={disabled}
        // Not `disabled`, which would drop the focus the pill holds.
        aria-disabled={busy || undefined}
        onClick={open}
      >
        {BULB}
        {m.hint_open()}
      </button>
      <span className="k-hint-failed" role="status">
        {failed && m.error_offline()}
      </span>
    </>
  );
}

/** An opened hint, on a soft panel. */
export function HintPanel({ doc }: { doc: RichDoc }) {
  return (
    <div className="k-hint">
      {BULB}
      <div className="k-hint-body">
        <p className="k-hint-label">{m.hint_open()}</p>
        <RichView doc={doc} />
      </div>
    </div>
  );
}

/** A question's explanation, on the same soft panel as an opened hint. */
export function ExplanationPanel({ doc }: { doc: RichDoc }) {
  return (
    <div className="k-hint">
      {INFO}
      <div className="k-hint-body">
        <p className="k-hint-label">{m.finish_explanations()}</p>
        <RichView doc={doc} />
      </div>
    </div>
  );
}

const INFO = (
  <svg className="k-bulb" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 7.5v.5" />
  </svg>
);

const BULB = (
  <svg className="k-bulb" viewBox="0 0 24 24" aria-hidden="true">
    <path d={BULB_PATH} />
  </svg>
);
