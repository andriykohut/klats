package sitting

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"testing"

	"github.com/andriykohut/klats/internal/events"
	"github.com/andriykohut/klats/internal/store"
	"github.com/andriykohut/klats/internal/store/db"
	"github.com/andriykohut/klats/internal/testfmt"
	"github.com/andriykohut/klats/internal/wire"
)

// setupDoc returns an engine over a database holding test "t1" of the
// questions with the settings s, which Start completes with the defaults.
func setupDoc(t *testing.T, s testfmt.Settings, qs []testfmt.Question) (*Engine, *store.Store) {
	t.Helper()
	st := openStore(t)
	doc, err := json.Marshal(testfmt.Test{ID: "t1", Version: 1, Title: "Тест", Palette: "teal", Settings: s, Questions: qs})
	if err != nil {
		t.Fatal(err)
	}
	if err := st.Q().InsertTest(context.Background(), db.InsertTestParams{ID: "t1", Title: "Тест", Doc: string(doc)}); err != nil {
		t.Fatal(err)
	}
	return newEngine(t, st, events.New()), st
}

// hinted returns three questions (see singles): q1 with the hint «Перша» for
// half a point, q2 with the free hint «Друга» and q3 with the explanation
// «Третє» and no hint.
func hinted() []testfmt.Question {
	qs := singles(3)
	qs[0].Hint = &testfmt.Hint{Content: rich("Перша"), Cost: 0.5}
	qs[1].Hint = &testfmt.Hint{Content: rich("Друга")}
	qs[2].Explanation = rich("Третє")
	return qs
}

func openHint(t *testing.T, e *Engine, device, question string) wire.HintResponse {
	t.Helper()
	res, err := e.OpenHint(device, question)
	if err != nil {
		t.Fatal(err)
	}
	return res
}

// studentHint returns the hint of the question as the device gets it on a
// resume.
func studentHint(t *testing.T, e *Engine, device, question string) *wire.StudentHint {
	t.Helper()
	res, err := e.Resume(device)
	if err != nil {
		t.Fatal(err)
	}
	for _, q := range res.Test.Questions {
		if q.ID == question {
			return q.Hint
		}
	}
	t.Fatalf("the device did not get %s", question)
	return nil
}

func isText(raw json.RawMessage, text string) bool { return string(raw) == string(rich(text)) }

func clearStale(t *testing.T, st *store.Store, r wire.AssignmentResults) {
	t.Helper()
	if err := st.Q().ClearExportStale(context.Background(), db.ClearExportStaleParams{ID: r.AssignmentID, ResultsRev: r.ResultsRev}); err != nil {
		t.Fatal(err)
	}
}

func TestStudentPayloadHidesUnopenedHints(t *testing.T) {
	e, _ := setupDoc(t, testfmt.Settings{}, hinted())
	info := start(t, e, nil)
	enter(t, e, info.Code, devA, "Шевченко")

	if h := studentHint(t, e, devA, "q1"); h == nil || !h.Paid || h.Content != nil {
		t.Errorf("q1 hint = %+v, want a closed paid one", h)
	}
	if h := studentHint(t, e, devA, "q2"); h == nil || h.Paid || h.Content != nil {
		t.Errorf("q2 hint = %+v, want a closed free one", h)
	}
	if h := studentHint(t, e, devA, "q3"); h != nil {
		t.Errorf("q3 hint = %+v, want none", h)
	}
	res, err := e.Resume(devA)
	if err != nil {
		t.Fatal(err)
	}
	raw, err := json.Marshal(res)
	if err != nil {
		t.Fatal(err)
	}
	for _, secret := range []string{"Перша", "Друга", "Третє", `"cost"`, `"explanation"`} {
		if strings.Contains(string(raw), secret) {
			t.Errorf("the payload holds %s: %s", secret, raw)
		}
	}
}

func TestEmptyHintIsNotOffered(t *testing.T) {
	qs := singles(1)
	qs[0].Hint = &testfmt.Hint{Content: rich(""), Cost: 0.5}
	e, _ := setupDoc(t, testfmt.Settings{}, qs)
	info := start(t, e, nil)
	enter(t, e, info.Code, devA, "Шевченко")
	if h := studentHint(t, e, devA, "q1"); h != nil {
		t.Errorf("hint = %+v, want none", h)
	}
	if _, err := e.OpenHint(devA, "q1"); !errors.Is(err, ErrNotFound) {
		t.Errorf("err = %v, want ErrNotFound", err)
	}
	if liveOf(t, e).HasHints || resultsOf(t, e, info.AssignmentID).HasHints {
		t.Error("a test with only an empty hint has hints")
	}
}

func TestOpenHint(t *testing.T) {
	e, st := setupDoc(t, testfmt.Settings{}, hinted())
	info := start(t, e, nil)
	p := enter(t, e, info.Code, devA, "Шевченко")
	submit(t, e, devA, change(p, "q1", 1, "o0"), change(p, "q2", 1, "o0"))
	clearStale(t, st, resultsOf(t, e, info.AssignmentID))

	if res := openHint(t, e, devA, "q1"); !isText(res.Content, "Перша") {
		t.Errorf("content = %s", res.Content)
	}
	if h := studentHint(t, e, devA, "q1"); h == nil || !isText(h.Content, "Перша") {
		t.Errorf("after a reload: hint = %+v", h)
	}
	if h := studentHint(t, e, devA, "q2"); h == nil || h.Content != nil {
		t.Errorf("q2 hint = %+v, want it still closed", h)
	}
	r := resultsOf(t, e, info.AssignmentID)
	row := r.Rows[0]
	if !r.HasHints || !r.ExportStale || !slices.Equal(row.Hints, []string{"q1"}) || !slices.Equal(row.Points, []float64{0.5, 1, 0}) || row.Earned != 1.5 {
		t.Errorf("results = %+v, row %+v", r, row)
	}
	if !slices.Equal(row.CorrectIDs, []string{"q1", "q2"}) || len(row.Given) != 0 || r.Questions[0].Correct != 1 {
		t.Errorf("correct = %v (%d on q1), given = %v", row.CorrectIDs, r.Questions[0].Correct, row.Given)
	}
	l := liveOf(t, e)
	if !l.HasHints || !slices.Equal(l.Rows[0].Hints, []int{0}) || l.Rows[0].Cells[0] != "correct" || *l.QuestionPct[0] != 100 {
		t.Errorf("live = %+v", l)
	}

	// A repeat, as after a lost reply, gives the same and changes nothing.
	clearStale(t, st, r)
	if res := openHint(t, e, devA, "q1"); !isText(res.Content, "Перша") {
		t.Errorf("second time: content = %s", res.Content)
	}
	again := resultsOf(t, e, info.AssignmentID)
	if again.ExportStale || again.ResultsRev != r.ResultsRev || again.Rows[0].Earned != 1.5 || !slices.Equal(again.Rows[0].Hints, []string{"q1"}) {
		t.Errorf("after a repeat: results = %+v", again)
	}
}

func TestHintsAreListedPerStudentOrder(t *testing.T) {
	qs := hinted()
	e, _ := setupDoc(t, testfmt.Settings{Draw: []testfmt.DrawLine{{Count: 3}}}, qs)
	info := start(t, e, nil)
	enter(t, e, info.Code, devA, "Шевченко")
	enter(t, e, info.Code, devB, "Франко")
	openHint(t, e, devA, "q2")
	openHint(t, e, devA, "q1")

	for _, row := range liveOf(t, e).Rows {
		if row.Name == "Франко Учень" {
			if row.Hints == nil || len(row.Hints) != 0 {
				t.Errorf("no hint opened: Hints = %v", row.Hints)
			}
			continue
		}
		var want []int
		for c, i := range row.Order {
			if qs[i].ID != "q3" {
				want = append(want, c)
			}
		}
		if !slices.Equal(row.Hints, want) {
			t.Errorf("order %v: Hints = %v, want %v", row.Order, row.Hints, want)
		}
	}
	rows := resultsOf(t, e, info.AssignmentID).Rows
	if rows[0].Hints == nil || rows[0].CorrectIDs == nil || !slices.Equal(rows[1].Hints, []string{"q1", "q2"}) {
		t.Errorf("results: hints = %v and %v", rows[0].Hints, rows[1].Hints)
	}
}

func TestOpenHintRefused(t *testing.T) {
	e, _ := setupDoc(t, testfmt.Settings{}, hinted())
	if _, err := e.OpenHint(devA, "q1"); !errors.Is(err, ErrNotJoined) {
		t.Errorf("before the start: err = %v, want ErrNotJoined", err)
	}
	info := start(t, e, nil)
	if _, err := e.OpenHint(devA, "q1"); !errors.Is(err, ErrNotJoined) {
		t.Errorf("never joined: err = %v, want ErrNotJoined", err)
	}
	p := enter(t, e, info.Code, devA, "Шевченко")
	for _, id := range []string{"q3", "q9", ""} {
		if _, err := e.OpenHint(devA, id); !errors.Is(err, ErrNotFound) {
			t.Errorf("%q: err = %v, want ErrNotFound", id, err)
		}
	}
	if err := e.Kick(p.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := e.OpenHint(devA, "q1"); !errors.Is(err, ErrKicked) {
		t.Errorf("kicked: err = %v, want ErrKicked", err)
	}

	enter(t, e, info.Code, devB, "Франко")
	openHint(t, e, devB, "q2")
	finish(t, e, devB)
	for _, id := range []string{"q1", "q2"} {
		if _, err := e.OpenHint(devB, id); !errors.Is(err, ErrNotJoined) {
			t.Errorf("%s once finished: err = %v, want ErrNotJoined", id, err)
		}
	}
	devC := strings.Repeat("c", 26)
	enter(t, e, info.Code, devC, "Українка")
	if err := e.End(); err != nil {
		t.Fatal(err)
	}
	if _, err := e.OpenHint(devC, "q1"); !errors.Is(err, ErrNotJoined) {
		t.Errorf("after the end: err = %v, want ErrNotJoined", err)
	}
	for _, row := range resultsOf(t, e, info.AssignmentID).Rows {
		if row.Name == "Українка Учень" && len(row.Hints) != 0 {
			t.Errorf("refused hints were recorded: %v", row.Hints)
		}
	}
}

func TestOpenHintOfQuestionNotAsked(t *testing.T) {
	qs := singles(4)
	for i := range qs {
		qs[i].Hint = &testfmt.Hint{Content: rich("Підказка")}
	}
	e, _ := setupDoc(t, testfmt.Settings{Draw: []testfmt.DrawLine{{Count: 2}}}, qs)
	info := start(t, e, nil)
	enter(t, e, info.Code, devA, "Шевченко")
	asked, _ := resumed(t, e, devA)
	for _, q := range qs {
		_, err := e.OpenHint(devA, q.ID)
		if slices.Contains(asked, q.ID) {
			if err != nil {
				t.Errorf("%s: err = %v", q.ID, err)
			}
		} else if !errors.Is(err, ErrNotFound) {
			t.Errorf("%s was not asked: err = %v, want ErrNotFound", q.ID, err)
		}
	}
}

func TestOpenHintSurvivesMove(t *testing.T) {
	e, _ := setupDoc(t, testfmt.Settings{}, hinted())
	info := start(t, e, nil)
	p := enter(t, e, info.Code, devA, "Шевченко")
	openHint(t, e, devA, "q1")
	join(t, e, info.Code, devB, "10.0.0.2")
	if err := e.Move(p.ID, devB); err != nil {
		t.Fatal(err)
	}
	if h := studentHint(t, e, devB, "q1"); h == nil || !isText(h.Content, "Перша") {
		t.Errorf("on the new device: hint = %+v", h)
	}
	if _, err := e.OpenHint(devA, "q2"); !errors.Is(err, ErrNotJoined) {
		t.Errorf("on the old device: err = %v, want ErrNotJoined", err)
	}
}

func TestOpenHintAfterKick(t *testing.T) {
	e, _ := setupDoc(t, testfmt.Settings{}, hinted())
	info := start(t, e, nil)
	p := enter(t, e, info.Code, devA, "Шевченко")
	openHint(t, e, devA, "q1")
	if err := e.Kick(p.ID); err != nil {
		t.Fatal(err)
	}
	p = enter(t, e, info.Code, devA, "Шевченко")
	if h := studentHint(t, e, devA, "q1"); h == nil || h.Content != nil {
		t.Errorf("after picking the name again: hint = %+v, want it closed", h)
	}
	submit(t, e, devA, change(p, "q1", 1, "o0"))
	if row := resultsOf(t, e, info.AssignmentID).Rows[0]; row.Points[0] != 1 || len(row.Hints) != 0 {
		t.Errorf("row = %+v, want the hint unpaid", row)
	}
}

func TestOpenHintSurvivesRestart(t *testing.T) {
	e, st := setupDoc(t, testfmt.Settings{}, hinted())
	info := start(t, e, nil)
	p := enter(t, e, info.Code, devA, "Шевченко")
	submit(t, e, devA, change(p, "q1", 1, "o0"))
	openHint(t, e, devA, "q1")

	e = newEngine(t, st, events.New())
	if h := studentHint(t, e, devA, "q1"); h == nil || !isText(h.Content, "Перша") {
		t.Errorf("after a restart: hint = %+v", h)
	}
	if row := liveOf(t, e).Rows[0]; !slices.Equal(row.Hints, []int{0}) {
		t.Errorf("after a restart: live hints = %v", row.Hints)
	}
	if err := e.End(); err != nil {
		t.Fatal(err)
	}
	e = newEngine(t, st, events.New())
	if row := resultsOf(t, e, info.AssignmentID).Rows[0]; row.Points[0] != 0.5 || !slices.Equal(row.Hints, []string{"q1"}) {
		t.Errorf("after the end and a restart: row = %+v", row)
	}
}

func TestWrittenAnswerHintCost(t *testing.T) {
	q := testfmt.Question{ID: "q1", Type: "open", Text: rich("Чому?"), Points: 1, Hint: &testfmt.Hint{Content: rich("Перша"), Cost: 0.5}}
	e, _ := setupDoc(t, testfmt.Settings{Reveal: testfmt.RevealMistakes}, []testfmt.Question{q})
	info := start(t, e, nil)
	p := enter(t, e, info.Code, devA, "Шевченко")
	openHint(t, e, devA, "q1")
	submit(t, e, devA, typedChange(p, "q1", 1, testfmt.Answer{Text: "Бо так"}))
	finish(t, e, devA)
	one := 1.0
	if err := e.SetOverride(info.AssignmentID, p.ID, "q1", &one); err != nil {
		t.Fatal(err)
	}

	row := resultsOf(t, e, info.AssignmentID).Rows[0]
	if row.Points[0] != 0.5 || row.Given["q1"] != 1 || !slices.Equal(row.CorrectIDs, []string{"q1"}) {
		t.Errorf("row = %+v, want 0.5 of the given 1, and correct", row)
	}
	if s := heartbeat(t, e, devA, 0); s.Result == nil || len(s.Result.Wrong) != 0 || s.Result.Correct != 1 {
		t.Errorf("result = %+v, want no mistake", s.Result)
	}
}

// explained returns n questions (see singles) with the explanation «Бо N» on
// every question but the second.
func explained(n int) []testfmt.Question {
	qs := singles(n)
	for i := range qs {
		if i != 1 {
			qs[i].Explanation = rich("Бо " + qs[i].ID)
		}
	}
	return qs
}

func explainAt(when string) testfmt.Settings {
	return testfmt.Settings{Reveal: testfmt.RevealExplanations, Explain: when}
}

// said returns the explanations of the result as "number mark text: content".
func said(r wire.FinishResult) []string {
	out := []string{}
	for _, x := range r.Explanations {
		out = append(out, fmt.Sprintf("%d %s %s: %s", x.Number, x.Mark, plain(x.Text), plain(x.Content)))
	}
	return out
}

func plain(raw json.RawMessage) string {
	var doc struct {
		Content []struct {
			Content []struct{ Text string }
		}
	}
	_ = json.Unmarshal(raw, &doc)
	if len(doc.Content) == 0 || len(doc.Content[0].Content) == 0 {
		return ""
	}
	return doc.Content[0].Content[0].Text
}

func endSitting(t *testing.T, e *Engine) {
	t.Helper()
	if err := e.End(); err != nil {
		t.Fatal(err)
	}
}

func TestExplanationsWaitForTheEnd(t *testing.T) {
	e, st := setupDoc(t, explainAt(testfmt.ExplainEnd), explained(3))
	info := start(t, e, nil)
	p := enter(t, e, info.Code, devA, "Шевченко")
	enter(t, e, info.Code, devB, "Франко")
	submit(t, e, devA, change(p, "q1", 1, "o0"), change(p, "q3", 1, "o1"))

	want := []string{"1 right Питання: Бо q1", "3 wrong Питання: Бо q3"}
	early := finish(t, e, devA)
	if early.Show != "explanations" || !slices.Equal(early.Wrong, []int{2, 3}) || early.Correct != 1 || !early.Later || len(early.Explanations) != 0 {
		t.Errorf("before the end: %+v", early)
	}
	if raw, _ := json.Marshal(heartbeat(t, e, devA, 0)); strings.Contains(string(raw), "Бо q") {
		t.Errorf("the status holds an explanation before the end: %s", raw)
	}
	endSitting(t, e)
	r := heartbeat(t, e, devA, 0).Result
	if r == nil || r.Later || !slices.Equal(said(*r), want) || !slices.Equal(r.Wrong, []int{2, 3}) {
		t.Errorf("after the end: %+v", r)
	}
	if r := heartbeat(t, newEngine(t, st, events.New()), devA, 0).Result; r == nil || !slices.Equal(said(*r), want) {
		t.Errorf("after a restart: %+v", r)
	}
}

func TestExplanationsAtFinish(t *testing.T) {
	e, _ := setupDoc(t, explainAt(testfmt.ExplainFinish), explained(1))
	info := start(t, e, nil)
	p := enter(t, e, info.Code, devA, "Шевченко")
	enter(t, e, info.Code, devB, "Франко")
	submit(t, e, devA, change(p, "q1", 1, "o0"))
	if r := finish(t, e, devA); r.Later || !slices.Equal(said(r), []string{"1 right Питання: Бо q1"}) {
		t.Errorf("finish = %+v", r)
	}
	if s := heartbeat(t, e, devB, 0); s.Result != nil {
		t.Errorf("a student still writing gets %+v", s.Result)
	}
}

func TestExplanationsUnsettled(t *testing.T) {
	e, _ := setupDoc(t, explainAt(testfmt.ExplainEnd), explained(1))
	info := start(t, e, nil)
	enter(t, e, info.Code, devA, "Шевченко")
	endSitting(t, e)
	if s := heartbeat(t, e, devA, 1); s.Result != nil {
		t.Errorf("with a change to send: result = %+v, want none", s.Result)
	}
	if s := heartbeat(t, e, devA, 0); s.Result == nil || !slices.Equal(said(*s.Result), []string{"1 wrong Питання: Бо q1"}) {
		t.Errorf("settled: result = %+v", s.Result)
	}
}

func TestExplanationsOwnOrder(t *testing.T) {
	s := explainAt(testfmt.ExplainFinish)
	s.ShuffleQuestions, s.Draw = true, []testfmt.DrawLine{{Count: 5}}
	e, _ := setupDoc(t, s, explained(12))
	info := start(t, e, nil)
	enter(t, e, info.Code, devA, "Шевченко")
	order, _ := resumed(t, e, devA)
	want := []string{}
	for i, id := range order {
		if id != "q2" {
			want = append(want, fmt.Sprintf("%d wrong Питання: Бо %s", i+1, id))
		}
	}
	if r := finish(t, e, devA); !slices.Equal(said(r), want) {
		t.Errorf("order %v: explanations = %v, want %v", order, said(r), want)
	}
}

func TestExplanationMarks(t *testing.T) {
	qs := singles(5)
	qs[0].Hint = &testfmt.Hint{Content: rich("Підказка"), Cost: 0.5}
	qs[1].Type, qs[1].Partial, qs[1].Points = "multi", true, 2
	qs[1].Options[1].Correct = true
	qs[1].Options = append(qs[1].Options, testfmt.Option{ID: "o2", Content: rich("може")})
	qs = append(qs, testfmt.Question{ID: "q6", Type: "open", Text: rich("Питання"), Points: 1})
	for i := range qs {
		qs[i].Explanation = rich("Бо")
	}
	e, _ := setupDoc(t, explainAt(testfmt.ExplainFinish), qs)
	info := start(t, e, nil)
	p := enter(t, e, info.Code, devA, "Шевченко")
	openHint(t, e, devA, "q1")
	submit(t, e, devA,
		change(p, "q1", 1, "o0"), // right, with a paid hint
		change(p, "q2", 1, "o0"), // partly right
		change(p, "q3", 1, "o1"), // wrong; q4 stays unanswered
		change(p, "q5", 1, "o0"),
		typedChange(p, "q6", 1, testfmt.Answer{Text: "Бо так"}),
	)
	marks := func(r wire.FinishResult) []string {
		out := []string{}
		for _, x := range r.Explanations {
			out = append(out, x.Mark)
		}
		return out
	}
	if got, want := marks(finish(t, e, devA)), []string{"right", "wrong", "wrong", "wrong", "right", "pending"}; !slices.Equal(got, want) {
		t.Errorf("marks = %v, want %v", got, want)
	}
	one := 1.0
	if err := e.SetOverride(info.AssignmentID, p.ID, "q6", &one); err != nil {
		t.Fatal(err)
	}
	if got := marks(*heartbeat(t, e, devA, 0).Result); got[5] != "right" {
		t.Errorf("graded in full: mark = %q, want right", got[5])
	}
}

func TestExplanationsOnlyWithTheirReveal(t *testing.T) {
	for _, reveal := range []string{testfmt.RevealGrade, testfmt.RevealMistakes, testfmt.RevealNothing} {
		for _, when := range []string{testfmt.ExplainEnd, testfmt.ExplainFinish} {
			e, _ := setupDoc(t, testfmt.Settings{Reveal: reveal, Explain: when}, explained(2))
			info := start(t, e, nil)
			enter(t, e, info.Code, devA, "Шевченко")
			if r := finish(t, e, devA); r.Later || len(r.Explanations) != 0 {
				t.Errorf("%s, %s, at finish: %+v", reveal, when, r)
			}
			endSitting(t, e)
			if r := heartbeat(t, e, devA, 0).Result; r == nil || r.Later || len(r.Explanations) != 0 {
				t.Errorf("%s, %s, at the end: %+v", reveal, when, r)
			}
		}
	}
}

func TestNoExplanationsToWaitFor(t *testing.T) {
	qs := singles(2)
	qs[0].Explanation = rich("")
	e, _ := setupDoc(t, explainAt(testfmt.ExplainEnd), qs)
	info := start(t, e, nil)
	enter(t, e, info.Code, devA, "Шевченко")
	if r := finish(t, e, devA); r.Later || len(r.Explanations) != 0 || !slices.Equal(r.Wrong, []int{1, 2}) {
		t.Errorf("finish = %+v", r)
	}
	endSitting(t, e)
	if r := heartbeat(t, e, devA, 0).Result; r == nil || r.Later || len(r.Explanations) != 0 {
		t.Errorf("after the end: %+v", r)
	}
}
