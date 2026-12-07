package sitting

import (
	"slices"

	"github.com/andriykohut/klats/internal/store/db"
	"github.com/andriykohut/klats/internal/testfmt"
	"github.com/andriykohut/klats/internal/wire"
)

// Check locks the device's participant's answer to the question, as the
// server holds it, and returns how it was answered and the question's
// explanation. From then on [Engine.Submit] ignores changes to it, and
// [Engine.Resume] lists it as checked, on whatever device the participant is
// moved to. Checking a question again changes nothing and returns the same
// reply, unless the teacher has since set the question's points.
//
// It returns [ErrKicked] if the teacher sent the device back to the name
// picker, [ErrNotJoined] unless the device writes as a participant of the
// running sitting who has not finished, and [ErrNotFound] for a test without
// [testfmt.Settings.Feedback] or a question the participant did not get.
func (e *Engine) Check(device, questionID string) (wire.CheckResponse, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.cur == nil {
		return wire.CheckResponse{}, ErrNotJoined
	}
	if e.cur.status[device] == statusKicked {
		return wire.CheckResponse{}, ErrKicked
	}
	p := e.cur.onDevice(device)
	if p == nil || p.state != stateWriting {
		return wire.CheckResponse{}, ErrNotJoined
	}
	if err := e.touch(device); err != nil {
		return wire.CheckResponse{}, err
	}
	i := slices.IndexFunc(p.questions, func(q testfmt.Question) bool { return q.ID == questionID })
	if i < 0 || !e.cur.test.Settings.Feedback() {
		return wire.CheckResponse{}, ErrNotFound
	}
	if !p.checked[questionID] {
		err := e.commit(func(q *db.Queries) (func(), error) {
			err := q.InsertCheck(ctx, db.InsertCheckParams{ParticipantID: p.id, QuestionID: questionID, CheckedAt: e.now().UnixMilli()})
			return func() { p.checked[questionID] = true }, err
		})
		if err != nil {
			return wire.CheckResponse{}, err
		}
	}
	q := p.questions[i]
	res := wire.CheckResponse{Mark: markOf(q, p, e.cur.grade(p))}
	if q.HasExplanation() {
		res.Explanation = q.Explanation
	}
	return res, nil
}
