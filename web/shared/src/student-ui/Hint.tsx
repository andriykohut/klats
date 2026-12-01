import { useState } from "react";
import { m } from "../paraglide/messages.js";
import { type RichDoc, RichView } from "../rich/RichView";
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

const BULB = (
  <svg className="k-bulb" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M9 18h6M10 21h4M8.5 15.5c-1.8-1.2-3-3.2-3-5.3A6.5 6.5 0 0 1 12 3.7a6.5 6.5 0 0 1 6.5 6.5c0 2.1-1.2 4.1-3 5.3-.4.3-.5.6-.5 1V18H9v-1.5c0-.4-.1-.7-.5-1z" />
  </svg>
);
