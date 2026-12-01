import type { LiveRow, LiveSnapshot } from "@klats/shared/generated/wire.ts";
import { gradeBand, gradeText } from "@klats/shared/grades.ts";
import { m } from "@klats/shared/paraglide/messages.js";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { SwitchButton, SwitchField } from "react-aria-components";
import { useLive } from "../../api/queries";
import { Banners } from "../../ui/Banners";
import { Icon } from "../../ui/icons";
import { LoadError } from "../../ui/LoadError";
import { TopBar } from "../../ui/TopBar";
import { BoardView } from "./BoardView";
import { EventsPanel } from "./EventsPanel";
import {
  type CellState,
  type JournalCell,
  type JournalColumn,
  type JournalRow,
  JournalTable,
  PendingGrade,
} from "./JournalTable";
import { gradeWidth, initials, padCells } from "./journal";
import { LiveTopBar } from "./LiveTopBar";
import { RowActions } from "./RowActions";
import { Summary } from "./Summary";
import "./live.css";

/** Where the «Приховати імена» choice is kept between lessons. */
const HIDDEN_KEY = "klats.live.hidden";

function hiddenAtStart(): boolean {
  try {
    return localStorage.getItem(HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
}

function keepHidden(on: boolean): void {
  try {
    localStorage.setItem(HIDDEN_KEY, on ? "1" : "0");
  } catch {}
}

/**
 * The live view at /live: the running sitting, or the last ended one until
 * the next starts. It brings its own bar. With no sitting since launch it is
 * a calm page with the app's bar that leads to «Мої тести».
 */
export function LivePage() {
  const live = useLive();
  if (live.data === undefined && !live.isError) return null;
  if (!live.data) {
    return (
      <div className="t-app">
        <TopBar />
        <Banners />
        <main className="t-main">
          {live.isError ? (
            <LoadError onRetry={() => live.refetch()} />
          ) : (
            <div className="t-page">
              <div className="t-empty">
                <span className="t-mark t-mark-big" aria-hidden="true">
                  <Icon name="check" />
                </span>
                <h1>{m.live_none_title()}</h1>
                <p>{m.live_none_text()}</p>
                <Link to="/" className="t-btn" data-variant="primary">
                  {m.nav_tests()}
                </Link>
              </div>
            </div>
          )}
        </main>
      </div>
    );
  }
  return <Live snap={live.data} />;
}

const STATE_NAMES: Partial<Record<CellState, () => string>> = {
  correct: m.live_legend_correct,
  wrong: m.live_legend_wrong,
  answered: m.live_legend_answered,
  pending: m.legend_pending,
  current: m.live_legend_current,
};

/** The states the legend explains, and, when the test has hints, their mark. */
function legendOf(hidden: boolean, hints: boolean) {
  const states: CellState[] = hidden
    ? ["answered", "pending", "current"]
    : ["correct", "wrong", "pending", "current"];
  const legend: { swatch: JournalCell; label: string }[] = states.map(
    (state) => ({ swatch: { state }, label: STATE_NAMES[state]?.() ?? "" }),
  );
  if (hints) {
    legend.push({
      swatch: { state: "empty", hint: true },
      label: m.live_legend_hint(),
    });
  }
  return legend;
}

/**
 * A live cell as the journal draws it: correct and wrong become "answered"
 * while names are hidden, a written answer waiting for the teacher
 * ("pending") shows as such either way since it says nothing about being
 * right, and a value this version does not know is empty.
 */
function liveCell(state: string, hidden: boolean): CellState {
  if (state === "correct" || state === "wrong") {
    return hidden ? "answered" : state;
  }
  if (state === "pending") return state;
  return state === "current" ? "current" : "empty";
}

/** The cell at `i` of row `r` as the journal draws it. */
function cellAt(r: LiveRow, i: number, hidden: boolean): JournalCell {
  const state = liveCell(r.cells[i], hidden);
  if (!r.hints.includes(i)) return { state };
  const name = STATE_NAMES[state]?.();
  const label = [name, m.live_legend_hint()].filter(Boolean).join(", ");
  return { state, hint: true, label };
}

function Live({ snap }: { snap: LiveSnapshot }) {
  const [hidden, setHidden] = useState(hiddenAtStart);
  const [board, setBoard] = useState(false);
  const ended = snap.sitting.ended;
  const who = hidden ? initials : (name: string) => name;
  // Rows in a pending name clash: the participant holding the name.
  const clashed = new Set(
    snap.events
      .filter((e) => e.pinned && e.kind === "name_clash")
      .map((e) => e.params.participantId),
  );
  const writing = snap.rows.filter((r) => r.status !== "finished").length;

  const after: JournalColumn[] = [
    { head: m.col_status(), width: 210 },
    {
      head: m.col_grade(),
      // Wide only while a pending grade is drawn: a finished row's, with names shown.
      width:
        !hidden && snap.rows.some((r) => r.grade != null && r.pending > 0)
          ? 190
          : gradeWidth(snap.sitting.scale),
      className: "j-grade",
    },
  ];
  // The server refuses kicks and renames once the sitting has ended.
  if (!ended) after.push({ head: "", width: 44 });

  // A drawn sitting gives each student a column per question they got, in
  // their own order, so the columns are numbered as on their screen.
  const questions = snap.drawn
    ? Math.max(0, ...snap.rows.map((r) => r.order?.length ?? 0))
    : snap.sitting.questionCount;
  const texts = snap.questionTexts ?? [];

  const rows: JournalRow[] = snap.rows.map((r) => {
    const clash = clashed.has(r.participantId);
    return {
      key: r.participantId,
      name: who(r.name),
      tone: clash ? "clash" : r.status === "offline" ? "offline" : undefined,
      cells: snap.drawn
        ? padCells(
            (r.order ?? []).map((at, i) => ({
              ...cellAt(r, i, hidden),
              title: m.journal_cell_question({
                number: at + 1,
                text: texts[at],
              }),
            })),
            questions,
          )
        : r.cells.map((_, i) => cellAt(r, i, hidden)),
      before: [
        <td key="pc" className="j-device" title={r.deviceLabel}>
          {r.deviceLabel}
        </td>,
      ],
      after: [
        <td key="status">
          <span className="j-chips">
            <StatusChip row={r} clash={clash} />
            {r.windowSwitches > 0 && (
              <span className="j-chip" data-tone="tang">
                {m.status_switches({ count: r.windowSwitches })}
              </span>
            )}
          </span>
        </td>,
        <td key="grade" className="j-grade">
          {r.grade != null &&
            !hidden &&
            (r.pending > 0 ? (
              <PendingGrade />
            ) : (
              <span
                className="j-gr"
                data-band={gradeBand(snap.sitting.scale, r.grade)}
              >
                {gradeText(snap.sitting.scale, r.grade)}
              </span>
            ))}
        </td>,
        ...(ended
          ? []
          : [
              <td key="menu" className="j-act">
                <RowActions
                  row={r}
                  name={who(r.name)}
                  timed={snap.sitting.timeMode !== "none"}
                />
              </td>,
            ]),
      ],
    };
  });

  return (
    <div className="l-app">
      <LiveTopBar
        sitting={snap.sitting}
        writing={writing}
        onBoard={() => setBoard(true)}
      />
      <Banners />
      <Summary counts={snap.counts} hidden={hidden} />
      <div className="l-main">
        <JournalTable
          questions={questions}
          before={[{ head: m.col_device(), width: 100, className: "j-device" }]}
          after={after}
          rows={rows}
          pct={snap.drawn ? undefined : snap.questionPct.map((p) => p ?? null)}
          footLabel={snap.drawn ? undefined : m.live_class_correct()}
          barLabel={(t) =>
            hidden
              ? m.live_bar_hidden({ answered: t.answered, left: t.left })
              : m.live_bar({ correct: t.good, wrong: t.bad, left: t.left })
          }
          legend={legendOf(hidden, snap.hasHints)}
          tools={
            <SwitchField
              className="j-switch"
              isSelected={hidden}
              onChange={(on) => {
                setHidden(on);
                keepHidden(on);
              }}
            >
              <SwitchButton className="j-switch-btn">
                <i className="j-switch-track" aria-hidden="true" />
                {m.live_hide_names()}
              </SwitchButton>
            </SwitchField>
          }
        />
        <EventsPanel
          events={snap.events}
          rows={snap.rows}
          who={who}
          hidden={hidden}
          scale={snap.sitting.scale}
        />
      </div>
      <BoardView
        isOpen={board && !ended}
        onClose={() => setBoard(false)}
        code={snap.sitting.code}
        endsAt={snap.sitting.timeMode === "common" ? snap.sitting.endsAt : 0}
        finished={snap.counts.finished}
        total={snap.counts.inTest}
      />
    </div>
  );
}

/**
 * The row's state. A clash shows «Без зв’язку» beside it while the holder is
 * offline, the case in which the events panel offers to move the name.
 */
function StatusChip({ row, clash }: { row: LiveRow; clash: boolean }) {
  if (clash) {
    return (
      <>
        <span className="j-chip" data-tone="red">
          {m.status_clash()}
        </span>
        {row.status === "offline" && (
          <span className="j-chip" data-tone="tang">
            {m.status_offline()}
          </span>
        )}
      </>
    );
  }
  if (row.status === "offline") {
    return (
      <span className="j-chip" data-tone="tang">
        {m.status_offline()}
      </span>
    );
  }
  if (row.status === "finished") {
    return (
      <span className="j-chip" data-tone="mint">
        {m.status_finished()}
      </span>
    );
  }
  return <span className="j-chip">{m.status_writing()}</span>;
}
