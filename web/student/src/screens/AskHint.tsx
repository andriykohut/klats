import { m } from "@klats/shared/paraglide/messages.js";
import { useId } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { Heading } from "react-aria-components/Heading";
import { Modal, ModalOverlay } from "react-aria-components/Modal";

/**
 * Asks whether to open a hint that costs points, without naming how many.
 * `onAnswer` gets whether the student wants it: «Скасувати» and Escape mean no.
 * A press outside does nothing, since it may be the second click of a
 * double-click on the pill.
 */
export function AskHint({
  isOpen,
  onAnswer,
}: {
  isOpen: boolean;
  onAnswer: (open: boolean) => void;
}) {
  const textId = useId();
  return (
    <ModalOverlay
      className="s-ask"
      isOpen={isOpen}
      onOpenChange={(open) => !open && onAnswer(false)}
      data-keys-off
    >
      <Modal className="s-ask-box">
        <Dialog role="alertdialog" aria-describedby={textId}>
          <Heading slot="title" className="s-ask-title">
            {m.hint_ask_title()}
          </Heading>
          <p className="s-ask-text" id={textId}>
            {m.hint_ask_text()}
          </p>
          <div className="s-ask-actions">
            <button
              type="button"
              className="s-btn s-btn-quiet"
              onClick={() => onAnswer(false)}
            >
              <span>{m.action_cancel()}</span>
            </button>
            <button
              type="button"
              className="s-btn"
              onClick={() => onAnswer(true)}
            >
              <span>{m.hint_ask_confirm()}</span>
            </button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
