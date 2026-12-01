package sitting

import (
	"slices"

	"github.com/andriykohut/klats/internal/store/db"
	"github.com/andriykohut/klats/internal/testfmt"
	"github.com/andriykohut/klats/internal/wire"
)

// OpenHint returns the hint of the question to the device and records that its
// participant opened it, which takes the hint's cost off the question's points
// (see [github.com/andriykohut/klats/internal/grading.Total]) and marks the
// assignment's export stale. An opened hint belongs to the participant: opening
// it again returns it and changes nothing, and [Engine.Resume] returns it from
// then on, on whatever device the participant is moved to.
//
// It returns [ErrKicked] if the teacher sent the device back to the name
// picker, [ErrNotJoined] unless the device writes as a participant of the
// running sitting who has not finished, and [ErrNotFound] for a question the
// participant did not get or one without a hint.
func (e *Engine) OpenHint(device, questionID string) (wire.HintResponse, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.cur == nil {
		return wire.HintResponse{}, ErrNotJoined
	}
	if e.cur.status[device] == statusKicked {
		return wire.HintResponse{}, ErrKicked
	}
	p := e.cur.onDevice(device)
	if p == nil || p.state != stateWriting {
		return wire.HintResponse{}, ErrNotJoined
	}
	if err := e.touch(device); err != nil {
		return wire.HintResponse{}, err
	}
	i := slices.IndexFunc(p.questions, func(q testfmt.Question) bool { return q.ID == questionID && q.HasHint() })
	if i < 0 {
		return wire.HintResponse{}, ErrNotFound
	}
	if !p.hints[questionID] {
		err := e.commit(func(q *db.Queries) (func(), error) {
			err := q.InsertHint(ctx, db.InsertHintParams{ParticipantID: p.id, QuestionID: questionID, OpenedAt: e.now().UnixMilli()})
			if err != nil {
				return nil, err
			}
			return func() { p.hints[questionID] = true }, q.SetExportStale(ctx, e.cur.assignment.ID)
		})
		if err != nil {
			return wire.HintResponse{}, err
		}
	}
	return wire.HintResponse{Content: p.questions[i].Hint.Content}, nil
}

// hasHints reports whether any question of the test has a hint to open.
func hasHints(t testfmt.Test) bool {
	return slices.ContainsFunc(t.Questions, testfmt.Question.HasHint)
}
