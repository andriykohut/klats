package sitting

import (
	"errors"
	"slices"
	"testing"

	"github.com/andriykohut/klats/internal/events"
	"github.com/andriykohut/klats/internal/testfmt"
	"github.com/andriykohut/klats/internal/wire"
)

// feedback returns the settings of a forward-only test that shows each
// question's mark and explanation right after its answer.
func feedback() testfmt.Settings {
	return testfmt.Settings{Reveal: testfmt.RevealExplanations, Explain: testfmt.ExplainAnswer, Navigation: testfmt.NavForward}
}

func check(t *testing.T, e *Engine, device, question string) wire.CheckResponse {
	t.Helper()
	res, err := e.Check(device, question)
	if err != nil {
		t.Fatal(err)
	}
	return res
}

func checked(t *testing.T, e *Engine, device string) []string {
	t.Helper()
	res, err := e.Resume(device)
	if err != nil {
		t.Fatal(err)
	}
	return res.Checked
}

func TestCheckMarksAndExplains(t *testing.T) {
	qs := explained(3)
	qs = append(qs, testfmt.Question{ID: "q4", Type: "open", Text: rich("Питання"), Points: 1, Explanation: rich("Бо q4")})
	e, _ := setupDoc(t, feedback(), qs)
	info := start(t, e, nil)
	p := enter(t, e, info.Code, devA, "Шевченко")
	submit(t, e, devA, change(p, "q1", 1, "o0"), change(p, "q2", 1, "o1"), typedChange(p, "q4", 1, testfmt.Answer{Text: "Бо так"}))

	for _, c := range []struct{ question, mark, explanation string }{
		{"q1", "right", "Бо q1"},
		{"q2", "wrong", ""},      // no explanation
		{"q3", "wrong", "Бо q3"}, // skipped
		{"q4", "pending", "Бо q4"},
	} {
		res := check(t, e, devA, c.question)
		if res.Mark != c.mark || plain(res.Explanation) != c.explanation {
			t.Errorf("%s: mark %q, explanation %q; want %q, %q", c.question, res.Mark, plain(res.Explanation), c.mark, c.explanation)
		}
	}
}

func TestCheckLocksTheAnswer(t *testing.T) {
	e, st := setupDoc(t, feedback(), explained(2))
	info := start(t, e, nil)
	p := enter(t, e, info.Code, devA, "Шевченко")
	submit(t, e, devA, change(p, "q1", 1, "o1"))
	if res := check(t, e, devA, "q1"); res.Mark != "wrong" {
		t.Fatalf("mark = %q, want wrong", res.Mark)
	}

	if res := submit(t, e, devA, change(p, "q1", 2, "o0")); len(res.Acks) != 1 || res.Rejected != 0 {
		t.Errorf("a change to a checked question: %+v, want acked and not rejected", res)
	}
	if res := check(t, e, devA, "q1"); res.Mark != "wrong" || plain(res.Explanation) != "Бо q1" {
		t.Errorf("checked again: %+v, want the same reply", res)
	}
	if got := checked(t, e, devA); !slices.Equal(got, []string{"q1"}) {
		t.Errorf("checked = %v, want [q1]", got)
	}

	after := newEngine(t, st, events.New())
	submit(t, after, devA, change(p, "q1", 3, "o0"))
	if got := checked(t, after, devA); !slices.Equal(got, []string{"q1"}) {
		t.Errorf("after a restart: checked = %v, want [q1]", got)
	}
	if r := finish(t, after, devA); !slices.Equal(r.Wrong, []int{1, 2}) {
		t.Errorf("wrong = %v, want [1 2]: the checked answer must stand", r.Wrong)
	}
}

func TestCheckRefusals(t *testing.T) {
	e, _ := setupDoc(t, explainAt(testfmt.ExplainFinish), explained(1))
	info := start(t, e, nil)
	enter(t, e, info.Code, devA, "Шевченко")
	if _, err := e.Check(devA, "q1"); !errors.Is(err, ErrNotFound) {
		t.Errorf("without feedback: err = %v, want ErrNotFound", err)
	}

	e, _ = setupDoc(t, feedback(), explained(1))
	info = start(t, e, nil)
	enter(t, e, info.Code, devA, "Шевченко")
	if _, err := e.Check(devA, "q9"); !errors.Is(err, ErrNotFound) {
		t.Errorf("a question the participant did not get: err = %v, want ErrNotFound", err)
	}
	if _, err := e.Check(devB, "q1"); !errors.Is(err, ErrNotJoined) {
		t.Errorf("a device that did not join: err = %v, want ErrNotJoined", err)
	}
	finish(t, e, devA)
	if _, err := e.Check(devA, "q1"); !errors.Is(err, ErrNotJoined) {
		t.Errorf("after finishing: err = %v, want ErrNotJoined", err)
	}
}

func TestStudentTestSaysFeedback(t *testing.T) {
	for _, c := range []struct {
		s    testfmt.Settings
		want bool
	}{
		{feedback(), true},
		{testfmt.Settings{Reveal: testfmt.RevealGrade, Explain: testfmt.ExplainAnswer, Navigation: testfmt.NavForward}, false},
	} {
		e, _ := setupDoc(t, c.s, explained(1))
		info := start(t, e, nil)
		enter(t, e, info.Code, devA, "Шевченко")
		res, err := e.Resume(devA)
		if err != nil {
			t.Fatal(err)
		}
		if res.Test.Feedback != c.want {
			t.Errorf("%s, %s: feedback = %v, want %v", c.s.Reveal, c.s.Explain, res.Test.Feedback, c.want)
		}
	}
}
