package grading

import (
	"encoding/json"
	"fmt"
	"slices"
	"testing"

	"github.com/andriykohut/klats/internal/testfmt"
)

func hintDoc(text string) json.RawMessage {
	if text == "" {
		return json.RawMessage(`{"type":"doc","content":[]}`)
	}
	return json.RawMessage(fmt.Sprintf(`{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":%q}]}]}`, text))
}

func TestTotalHints(t *testing.T) {
	half, right := 0.5, testfmt.Answer{Items: []string{"a"}}
	single := q("single", false, "a")
	multi := q("multi", true, "a", "b")
	multi.Points = 2
	open := testfmt.Question{Type: "open", Points: 1}
	written := testfmt.Answer{Text: "Бо так"}
	one := 1.0
	for _, c := range []struct {
		name     string
		q        testfmt.Question
		answer   testfmt.Answer
		override *float64
		hint     string
		cost     float64
		opened   bool

		points  float64
		full    bool
		missed  bool
		pending int
	}{
		{"right, unopened", single, right, nil, "Підказка", 0.5, false, 1, true, false, 0},
		{"right, opened", single, right, nil, "Підказка", 0.5, true, 0.5, true, false, 0},
		{"free", single, right, nil, "Підказка", 0, true, 1, true, false, 0},
		{"cost over points", single, right, nil, "Підказка", 3, true, 0, true, false, 0},
		{"partly right", multi, right, nil, "Підказка", 1.5, true, 0, false, true, 0},
		{"unanswered", single, testfmt.Answer{}, nil, "Підказка", 0.5, true, 0, false, true, 0},
		{"hand-set", single, right, &one, "Підказка", 0.5, true, 1, true, false, 0},
		{"hand-set lower", single, right, &half, "Підказка", 0.5, true, 0.5, false, true, 0},
		{"written", open, written, &one, "Підказка", 0.5, true, 0.5, true, false, 0},
		{"written, waiting", open, written, nil, "Підказка", 0.5, true, 0, false, false, 1},
		{"empty hint", single, right, nil, "", 0.5, true, 1, true, false, 0},
	} {
		c.q.ID, c.q.Hint = "q1", &testfmt.Hint{Content: hintDoc(c.hint), Cost: c.cost}
		overrides := map[string]float64{}
		if c.override != nil {
			overrides["q1"] = *c.override
		}
		hints := map[string]bool{"q1": c.opened}
		r := Total(testfmt.Test{Settings: testfmt.DefaultSettings(), Questions: []testfmt.Question{c.q}}, map[string]testfmt.Answer{"q1": c.answer}, overrides, hints)
		if r.PerQuestion["q1"] != c.points || r.Full["q1"] != c.full {
			t.Errorf("%s: points %v, full %t; want %v, %t", c.name, r.PerQuestion["q1"], r.Full["q1"], c.points, c.full)
		}
		if got := slices.Contains(r.Missed, 0); got != c.missed || r.Pending != c.pending {
			t.Errorf("%s: missed %t, pending %d; want %t, %d", c.name, got, r.Pending, c.missed, c.pending)
		}
	}
}

func TestTotalHintsAddUp(t *testing.T) {
	hint := &testfmt.Hint{Content: hintDoc("Підказка"), Cost: 0.5}
	var test testfmt.Test
	test.Settings = testfmt.DefaultSettings()
	for _, id := range []string{"q1", "q2", "q3"} {
		question := q("single", false, "a")
		question.ID, question.Hint = id, hint
		test.Questions = append(test.Questions, question)
	}
	right := testfmt.Answer{Items: []string{"a"}}
	r := Total(test, map[string]testfmt.Answer{"q1": right, "q2": right}, nil, map[string]bool{"q2": true, "q3": true})

	near(t, r.Earned, 1.5)
	near(t, r.Max, 3)
	if r.Correct != 2 || !slices.Equal(r.Missed, []int{2}) {
		t.Errorf("Correct = %d, Missed = %v; want 2, [2]", r.Correct, r.Missed)
	}
	if r.Grade != 6 {
		t.Errorf("Grade = %d, want 6, for 1.5 of 3 points", r.Grade)
	}
}
