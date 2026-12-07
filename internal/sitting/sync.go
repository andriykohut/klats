package sitting

import (
	"database/sql"
	"encoding/json"
	"errors"
	"log/slog"
	"slices"
	"strconv"
	"time"

	"github.com/andriykohut/klats/internal/grading"
	"github.com/andriykohut/klats/internal/store/db"
	"github.com/andriykohut/klats/internal/testfmt"
	"github.com/andriykohut/klats/internal/wire"
)

const (
	// maxChanges caps the changes in one Submit call and maxChangeID the
	// length of a change id in bytes.
	maxChanges  = 200
	maxChangeID = 64

	// offlineAfter is how long a writing participant's device may stay silent
	// before the teacher is told it is offline.
	offlineAfter = 15 * time.Second
)

// Values of [wire.Explanation.Mark].
const (
	markRight   = "right"
	markWrong   = "wrong"
	markPending = "pending"
)

// delivery is a change that was stored.
type delivery struct {
	a        *active
	p        *participant
	question string
	answer   testfmt.Answer
	late     bool
}

// Submit stores the device's answer changes and returns their acks with the
// device's status. A change is stored only when its seq is higher than the
// seq stored for its participant and question; a lower or equal seq and a
// change id already seen are acked and ignored, as are changes to a question
// the participant had checked (see [Engine.Check]) and changes from a locked
// participant: one who finished on their own, or was finished by the end of
// the sitting and has since settled (see below). A settled participant still
// takes what devices it was moved off deliver, as they never showed a result.
//
// The device may send changes for the participant it writes as, and for
// participants moved off it to another device. Changes for anyone else, and
// malformed changes (a missing or over-long change id, a seq below 1, a
// question the participant did not get, an answer its question's CleanAnswer
// rejects) are acked but counted in Rejected.
// Any stored change marks the assignment's export stale and bumps its
// results revision, once per call and assignment. After the sitting has ended,
// changes from participants it finished are still stored, flagged late: the
// participant is regraded and a late_answers event is raised. In a test with
// a time limit, a change stored more than 10 s after the participant's
// deadline (see deadline) is stored too, flagged late; while the sitting runs,
// it raises an overtime_answers event instead. Either event comes once per
// participant and call, with the count of its late changes.
//
// pending is how many unacked changes the device holds after this call. A
// participant finished by the end of the last sitting is shown no result
// until its device sends pending 0, which settles it: it is locked, so the
// grade it then sees can't be probed with more changes.
//
// It returns [ErrInvalid] for more than 200 changes and [ErrKicked] if the
// teacher sent the device back to the name picker.
func (e *Engine) Submit(device string, changes []wire.AnswerChange, pending int) (wire.SubmitResult, error) {
	if len(changes) > maxChanges {
		return wire.SubmitResult{}, ErrInvalid
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.cur != nil && e.cur.status[device] == statusKicked {
		return wire.SubmitResult{}, ErrKicked
	}
	res := wire.SubmitResult{Acks: []string{}}
	if len(changes) > 0 {
		err := e.commit(func(q *db.Queries) (func(), error) { return e.deliver(q, device, changes, &res.Rejected) })
		if err != nil {
			return wire.SubmitResult{}, err
		}
		for _, c := range changes {
			res.Acks = append(res.Acks, c.ChangeID)
		}
	}
	if err := e.touch(device); err != nil {
		return wire.SubmitResult{}, err
	}
	if err := e.settle(device, pending); err != nil {
		return wire.SubmitResult{}, err
	}
	res.Status = e.status(device)
	return res, nil
}

// deliver writes the changes that pass Submit's rules, counting refused ones in
// rejected, and returns the in-memory change.
func (e *Engine) deliver(q *db.Queries, device string, changes []wire.AnswerChange, rejected *int) (func(), error) {
	var stored []delivery
	loaded := map[string]*active{} // ended sittings read for this call, by id
	for _, c := range changes {
		a, p, err := e.writer(q, loaded, device, c.ParticipantID)
		if err != nil {
			return nil, err
		}
		var answer testfmt.Answer
		ok := p != nil
		if ok {
			answer, ok = checkChange(p.questions, c)
		}
		if !ok {
			*rejected++
			continue
		}
		if p.refuses(device) || p.checked[c.QuestionID] {
			continue
		}
		seen, err := q.ChangeSeen(ctx, c.ChangeID)
		if err != nil {
			return nil, err
		}
		if seen {
			continue
		}
		b, err := json.Marshal(answer)
		if err != nil {
			return nil, err
		}
		now := e.now()
		var late int64
		if a.sitting.EndedAt.Valid || a.overtime(p, now) {
			late = 1
		}
		n, err := q.UpsertAnswer(ctx, db.UpsertAnswerParams{
			ParticipantID: p.id, QuestionID: c.QuestionID, Value: string(b), Seq: c.Seq,
			ChangeID: c.ChangeID, ReceivedAt: now.UnixMilli(), Late: late,
		})
		if err != nil {
			return nil, err
		}
		if n > 0 {
			stored = append(stored, delivery{a, p, c.QuestionID, answer, late == 1})
		}
	}

	lateCount := map[*participant]int{}
	var flagged []delivery // the first late delivery of each participant
	for _, d := range stored {
		if !d.late {
			continue
		}
		if lateCount[d.p] == 0 {
			flagged = append(flagged, d)
		}
		lateCount[d.p]++
	}
	for _, d := range flagged {
		kind := "overtime_answers"
		if d.a.sitting.EndedAt.Valid {
			kind = "late_answers"
		}
		if _, err := e.raise(q, d.a.sitting.ID, kind, map[string]string{"name": d.p.name, "count": strconv.Itoa(lateCount[d.p])}, false); err != nil {
			return nil, err
		}
	}
	// Any stored answer, live or late, changes the results an export holds.
	marked := map[string]bool{}
	for _, d := range stored {
		if id := d.a.assignment.ID; !marked[id] {
			marked[id] = true
			if err := q.SetExportStale(ctx, id); err != nil {
				return nil, err
			}
		}
	}
	return func() {
		for _, d := range stored {
			d.p.answers[d.question] = d.answer
			d.p.late[d.question] = d.late
			if d.p.offline {
				d.p.synced++
			}
		}
		// After the end, the device showing the grade fetches it again.
		for _, d := range flagged {
			if d.a.sitting.EndedAt.Valid {
				e.publishStatus(d.p.device)
			}
		}
	}, nil
}

// writer returns the participant with the id, and its sitting, if the device
// may send changes for it: it is not kicked, and it writes on the device or
// was moved off it. It returns a nil participant otherwise. A participant of
// an older sitting is read from the database, through loaded.
func (e *Engine) writer(q *db.Queries, loaded map[string]*active, device, participantID string) (*active, *participant, error) {
	a, p := e.held(participantID)
	if p == nil {
		row, err := q.GetParticipant(ctx, participantID)
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil, nil
		}
		if err != nil {
			return nil, nil, err
		}
		if a = loaded[row.SittingID]; a == nil {
			s, err := q.GetSitting(ctx, row.SittingID)
			if err != nil {
				return nil, nil, err
			}
			if a, err = e.loadSitting(q, s); err != nil {
				return nil, nil, err
			}
			loaded[s.ID] = a
		}
		p = a.byID(participantID)
	}
	if p.state == stateKicked || (p.device != device && !slices.Contains(a.movedFrom[device], p.id)) {
		return nil, nil, nil
	}
	return a, p, nil
}

// checkChange returns the change's answer cleaned for the question (see
// [testfmt.Question.CleanAnswer]), and whether the change is well formed for
// the participant's questions qs: a change id of 1 to 64 bytes, a seq of at
// least 1, a question in qs and an answer valid for it.
func checkChange(qs []testfmt.Question, c wire.AnswerChange) (testfmt.Answer, bool) {
	i := slices.IndexFunc(qs, func(q testfmt.Question) bool { return q.ID == c.QuestionID })
	if c.ChangeID == "" || len(c.ChangeID) > maxChangeID || c.Seq < 1 || i < 0 {
		return testfmt.Answer{}, false
	}
	return qs[i].CleanAnswer(c.Answer)
}

// touch records a request from the device: the participant it writes as in
// the running sitting is seen now and, if it was offline, an online event
// reports the changes stored meanwhile. The caller holds e.mu.
func (e *Engine) touch(device string) error {
	if e.cur == nil {
		return nil
	}
	p := e.cur.onDevice(device)
	if p == nil {
		return nil
	}
	p.lastSeen = e.now()
	if !p.offline {
		return nil
	}
	return e.commit(func(q *db.Queries) (func(), error) {
		_, err := e.raise(q, e.cur.sitting.ID, "online", map[string]string{"name": p.name, "synced": strconv.Itoa(p.synced)}, false)
		return func() { p.offline, p.synced = false, 0 }, err
	})
}

// held returns the participant with the id, and its sitting, from the running
// or the last ended sitting, or nils.
func (e *Engine) held(participantID string) (*active, *participant) {
	for _, a := range []*active{e.cur, e.ended} {
		if a != nil {
			if p := a.byID(participantID); p != nil {
				return a, p
			}
		}
	}
	return nil, nil
}

// Heartbeat records that the device is still there and returns its status.
// pending is how many unacked changes the device holds, as in [Engine.Submit].
func (e *Engine) Heartbeat(device string, pending int) (wire.Status, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if err := e.touch(device); err != nil {
		return wire.Status{}, err
	}
	if err := e.settle(device, pending); err != nil {
		return wire.Status{}, err
	}
	return e.status(device), nil
}

// ender returns the participant the device was writing as at the end of the
// last ended sitting, or nil if a sitting runs (e.ended is then nil), or the
// device's last part in that sitting was being kicked or moved off, or it had
// none. The caller holds e.mu.
func (e *Engine) ender(device string) *participant {
	if a := e.ended; a != nil && a.status[device] == statusWriting {
		return a.onDevice(device)
	}
	return nil
}

// settle locks the device's participant in the last ended sitting once the
// device holds no pending changes. The caller holds e.mu.
func (e *Engine) settle(device string, pending int) error {
	if p := e.ender(device); p != nil && pending == 0 {
		return e.lock(p)
	}
	return nil
}

// lock stops a participant finished by the end of the sitting from taking
// more late changes, so its result can be shown. The caller holds e.mu.
func (e *Engine) lock(p *participant) error {
	if p.finishedBy != finishedByEnd {
		return nil
	}
	return e.commit(func(q *db.Queries) (func(), error) {
		err := q.SetFinishedBy(ctx, db.SetFinishedByParams{FinishedBy: valid(finishedByEndSynced), ID: p.id})
		return func() { p.finishedBy = finishedByEndSynced }, err
	})
}

func (p *participant) locked() bool {
	return p.finishedBy == finishedByStudent || p.finishedBy == finishedByEndSynced
}

// refuses reports whether the participant takes no more changes from the
// device: none at all once it finished on its own, and none from its current
// device once settled after the end.
func (p *participant) refuses(device string) bool {
	return p.finishedBy == finishedByStudent || (p.finishedBy == finishedByEndSynced && device == p.device)
}

// status returns the device's status: from the running sitting if one runs,
// with the time left while its participant writes a timed test (see
// [wire.Status]), else "ended" for the device's participant in the last ended
// sitting (see ender), with its result once it is locked, and "unjoined"
// otherwise. The caller holds e.mu.
func (e *Engine) status(device string) wire.Status {
	if a := e.cur; a != nil {
		switch s := a.status[device]; s {
		case statusKicked, statusMoved:
			return wire.Status{State: s}
		case statusWriting:
			p := a.onDevice(device)
			if p.state != stateFinished {
				return wire.Status{State: statusWriting, RemainingMs: a.remainingMs(p, e.now())}
			}
			r := a.finishResult(p)
			return wire.Status{State: statusFinished, Result: &r}
		}
	}
	p := e.ender(device)
	if p == nil {
		return wire.Status{State: statusUnjoined}
	}
	s := wire.Status{State: statusEnded}
	if p.locked() {
		r := e.ended.finishResult(p)
		s.Result = &r
	}
	return s
}

// Finish ends the test for the participant the device writes as, locks its
// answers, raises a finished event and returns the grade. Finishing again
// returns the grade as it stands. Finishing after the sitting ended locks a
// participant the end finished (see [Engine.Submit]) and returns its grade.
// It returns [ErrKicked] if the teacher sent the device back to the name
// picker, and [ErrNotJoined] wherever [Engine.Heartbeat] reports "unjoined".
func (e *Engine) Finish(device string) (wire.FinishResult, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if err := e.touch(device); err != nil {
		return wire.FinishResult{}, err
	}
	if a := e.cur; a != nil {
		if a.status[device] == statusKicked {
			return wire.FinishResult{}, ErrKicked
		}
		p := a.onDevice(device)
		if p == nil {
			return wire.FinishResult{}, ErrNotJoined
		}
		if p.state == stateWriting {
			if err := e.finish(p); err != nil {
				return wire.FinishResult{}, err
			}
		}
		return a.finishResult(p), nil
	}
	p := e.ender(device)
	if p == nil {
		return wire.FinishResult{}, ErrNotJoined
	}
	if err := e.lock(p); err != nil {
		return wire.FinishResult{}, err
	}
	return e.ended.finishResult(p), nil
}

func (e *Engine) finish(p *participant) error {
	now := e.now().UnixMilli()
	res := e.cur.grade(p)
	return e.commit(func(q *db.Queries) (func(), error) {
		err := q.FinishParticipant(ctx, db.FinishParticipantParams{FinishedBy: valid(finishedByStudent), FinishedAt: sql.NullInt64{Int64: now, Valid: true}, ID: p.id})
		if err != nil {
			return nil, err
		}
		_, err = e.raise(q, e.cur.sitting.ID, "finished", map[string]string{"name": p.name, "grade": strconv.Itoa(res.Grade), "pending": strconv.FormatBool(res.Pending > 0)}, false)
		return func() {
			p.state, p.finishedBy, p.finishedAt = stateFinished, finishedByStudent, now
			e.publishStatus(p.device)
		}, err
	})
}

// Focus records that the device's page lost (left) or regained focus. Each
// time a writing participant leaves, its window switch count goes up and a
// window_switch event is raised. Errors are logged, as the device has no use
// for them.
func (e *Engine) Focus(device string, left bool) {
	e.mu.Lock()
	defer e.mu.Unlock()
	err := e.touch(device)
	if err == nil && left && e.cur != nil {
		if p := e.cur.onDevice(device); p != nil && p.state == stateWriting {
			n := p.switches + 1
			err = e.commit(func(q *db.Queries) (func(), error) {
				if err := q.SetWindowSwitches(ctx, db.SetWindowSwitchesParams{WindowSwitches: int64(n), ID: p.id}); err != nil {
					return nil, err
				}
				_, err := e.raise(q, e.cur.sitting.ID, "window_switch", map[string]string{"name": p.name, "count": strconv.Itoa(n)}, false)
				return func() { p.switches = n }, err
			})
		}
	}
	if err != nil {
		slog.Error("sitting: record focus", "err", err)
	}
}

// Tick raises one offline event for each writing participant whose device
// has sent nothing for 15 s. The program calls it every 2 s. Errors are
// logged.
func (e *Engine) Tick() {
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.cur == nil {
		return
	}
	now := e.now()
	var gone []*participant
	for _, p := range e.cur.participants {
		if p.state == stateWriting && !p.offline && now.Sub(p.lastSeen) >= offlineAfter {
			gone = append(gone, p)
		}
	}
	if len(gone) == 0 {
		return
	}
	err := e.commit(func(q *db.Queries) (func(), error) {
		for _, p := range gone {
			if _, err := e.raise(q, e.cur.sitting.ID, "offline", map[string]string{"name": p.name}, false); err != nil {
				return nil, err
			}
		}
		return func() {
			for _, p := range gone {
				p.offline, p.synced = true, 0
			}
		}, nil
	})
	if err != nil {
		slog.Error("sitting: mark devices offline", "err", err)
	}
}

// grade grades the participant against their own questions of the sitting's
// test snapshot.
func (a *active) grade(p *participant) grading.Result {
	return grading.Total(a.testOf(p), p.answers, p.overrides, p.hints)
}

// finishResult returns what the participant's device is told of its grade,
// as much as the test's Reveal setting allows (see [wire.FinishResult]). Every
// result a device gets comes from here.
func (a *active) finishResult(p *participant) wire.FinishResult {
	s := a.test.Settings
	res := wire.FinishResult{Scale: s.Scale.Kind, Show: s.Reveal, Total: len(p.questions)}
	if s.Reveal == testfmt.RevealNothing {
		return res
	}
	r := a.grade(p)
	res.Grade, res.Correct, res.Pending = r.Grade, r.Correct, r.Pending > 0
	if s.Reveal == testfmt.RevealMistakes || s.Reveal == testfmt.RevealExplanations {
		for _, i := range r.Missed {
			res.Wrong = append(res.Wrong, i+1)
		}
	}
	if s.Reveal != testfmt.RevealExplanations {
		return res
	}
	if s.Explain == testfmt.ExplainEnd && !a.sitting.EndedAt.Valid {
		res.Later = slices.ContainsFunc(p.questions, testfmt.Question.HasExplanation)
		return res
	}
	for i, q := range p.questions {
		if !q.HasExplanation() {
			continue
		}
		res.Explanations = append(res.Explanations, wire.Explanation{Number: i + 1, Mark: markOf(q, p, r), Text: q.Text, Content: q.Explanation})
	}
	return res
}

// markOf returns the [wire.Explanation.Mark] of the participant's answer to q,
// r being the participant's grade.
func markOf(q testfmt.Question, p *participant, r grading.Result) string {
	if _, overridden := p.overrides[q.ID]; grading.IsPending(q, p.answers[q.ID], overridden) {
		return markPending
	}
	if r.Full[q.ID] {
		return markRight
	}
	return markWrong
}
