package testfmt

import (
	"encoding/json"
	"maps"
	"slices"
	"strings"
	"testing"
)

// extraQ is a question of the given type that decodes, with none of the fields
// the type could use filled in.
func extraQ(kind string) Question {
	return Question{ID: "q1", Type: kind, Text: rj("Q"), Points: 1}
}

func TestDecodeKeepsHintAndExplanationForEveryType(t *testing.T) {
	for _, kind := range slices.Sorted(maps.Keys(kinds)) {
		q := extraQ(kind)
		q.Hint = &Hint{Content: rj("Підказка"), Cost: 0.5}
		q.Explanation = rj("Пояснення")
		got := mustDecodeQ(t, q)
		if got.Hint == nil || string(got.Hint.Content) != string(rj("Підказка")) || got.Hint.Cost != 0.5 {
			t.Errorf("%s: hint = %+v", kind, got.Hint)
		}
		if string(got.Explanation) != string(rj("Пояснення")) {
			t.Errorf("%s: explanation = %s", kind, got.Explanation)
		}
		if !got.HasHint() || !got.HasExplanation() {
			t.Errorf("%s: HasHint = %t, HasExplanation = %t", kind, got.HasHint(), got.HasExplanation())
		}
	}
}

func TestDecodeWithoutHintAndExplanation(t *testing.T) {
	for name, extra := range map[string]string{"missing": "", "null": `,"hint":null,"explanation":null`} {
		raw := `{"id":"t","title":"T","questions":[{"id":"q1","type":"open","points":1` + extra + `}]}`
		q := decode(t, []byte(raw)).Questions[0]
		if q.HasHint() || q.HasExplanation() {
			t.Errorf("%s: hint = %+v, explanation = %q", name, q.Hint, q.Explanation)
		}
		out, err := json.Marshal(q)
		if err != nil || strings.Contains(string(out), "hint") || strings.Contains(string(out), "explanation") {
			t.Errorf("%s: encodes as %s, err %v", name, out, err)
		}
	}
}

func TestDecodeHintCost(t *testing.T) {
	for cost, ok := range map[float64]bool{
		0: true, 0.5: true, 1.5: true, 3: true, 12: true,
		-0.5: false, 0.3: false, 12.5: false,
	} {
		q := extraQ("single")
		q.Hint = &Hint{Content: rj("Підказка"), Cost: cost}
		got, err := decodeQ(t, q)
		if (err == nil) != ok {
			t.Errorf("cost %v: err = %v", cost, err)
		}
		if ok && err == nil && got.Hint.Cost != cost {
			t.Errorf("cost %v decodes as %v", cost, got.Hint.Cost)
		}
	}
}

func TestDecodeRejectsBadHintDocument(t *testing.T) {
	gap := json.RawMessage(`{"type":"doc","content":[{"type":"paragraph","content":[{"type":"gap","attrs":{"id":"g1"}}]}]}`)
	hint, explanation := extraQ("gaps"), extraQ("gaps")
	hint.Hint = &Hint{Content: gap}
	explanation.Explanation = gap
	for name, q := range map[string]Question{"hint": hint, "explanation": explanation} {
		if _, err := decodeQ(t, q); err == nil {
			t.Errorf("a gap in the %s: want error", name)
		}
	}
}

func TestEmptyHintAndExplanationCountAsAbsent(t *testing.T) {
	for name, empty := range map[string]json.RawMessage{"blank paragraph": rj(""), "no content": json.RawMessage(emptyDocJSON)} {
		q := extraQ("single")
		q.Hint = &Hint{Content: empty, Cost: 0.5}
		q.Explanation = empty
		got := mustDecodeQ(t, q)
		if got.Hint == nil || got.Hint.Cost != 0.5 || got.Explanation == nil {
			t.Errorf("%s: hint = %+v, explanation = %q, want both kept", name, got.Hint, got.Explanation)
		}
		if got.HasHint() || got.HasExplanation() {
			t.Errorf("%s: HasHint = %t, HasExplanation = %t, want false", name, got.HasHint(), got.HasExplanation())
		}
	}
}

func TestDecodeVersion(t *testing.T) {
	plain := func(change func(*Test)) Test {
		tst := Test{ID: "t1", Version: 1, Title: "T", Questions: []Question{extraQ("single")}}
		change(&tst)
		return tst
	}
	addHint := func(tst *Test) { tst.Questions[0].Hint = &Hint{Content: rj("Підказка")} }
	for name, c := range map[string]struct {
		in   Test
		want int
	}{
		"plain":              {plain(func(*Test) {}), 1},
		"hint":               {plain(addHint), 2},
		"explanation":        {plain(func(tst *Test) { tst.Questions[0].Explanation = rj("Пояснення") }), 2},
		"reveal":             {plain(func(tst *Test) { tst.Settings.Reveal = RevealExplanations }), 2},
		"empty hint":         {plain(func(tst *Test) { tst.Questions[0].Hint = &Hint{Content: rj(""), Cost: 0.5} }), 1},
		"2 with none of it":  {plain(func(tst *Test) { tst.Version = 2 }), 1},
		"2 with a hint":      {plain(func(tst *Test) { tst.Version = 2; addHint(tst) }), 2},
		"missing, with hint": {plain(func(tst *Test) { tst.Version = 0; addHint(tst) }), 2},
	} {
		raw, err := json.Marshal(c.in)
		if err != nil {
			t.Fatal(err)
		}
		if got := decode(t, raw).Version; got != c.want {
			t.Errorf("%s: version = %d, want %d", name, got, c.want)
		}
	}
}

func TestDecodeExplain(t *testing.T) {
	for name, c := range map[string]struct {
		settings, want string
	}{
		"missing":              {`{"reveal":"explanations"}`, ExplainEnd},
		"end":                  {`{"reveal":"explanations","explain":"end"}`, ExplainEnd},
		"finish":               {`{"reveal":"explanations","explain":"finish"}`, ExplainFinish},
		"kept with the grade":  {`{"reveal":"grade","explain":"finish"}`, ExplainFinish},
		"kept without results": {`{"reveal":"nothing","explain":"finish"}`, ExplainFinish},
		"answer":               {`{"reveal":"explanations","explain":"answer","navigation":"forward"}`, ExplainAnswer},
		"answer, kept free":    {`{"reveal":"grade","explain":"answer"}`, ExplainAnswer},
	} {
		got := decode(t, []byte(`{"id":"t","title":"T","questions":[],"settings":`+c.settings+`}`)).Settings.Explain
		if got != c.want {
			t.Errorf("%s: explain = %q, want %q", name, got, c.want)
		}
	}
	if _, err := Decode([]byte(`{"id":"t","title":"T","questions":[],"settings":{"explain":"later"}}`)); err == nil {
		t.Error(`explain "later": want error`)
	}
	for _, nav := range []string{``, `,"navigation":"free"`} {
		if _, err := Decode([]byte(`{"id":"t","title":"T","questions":[],"settings":{"reveal":"explanations","explain":"answer"` + nav + `}}`)); err == nil {
			t.Errorf(`explanations after each answer with navigation %q: want error`, nav)
		}
	}
}

func TestFeedback(t *testing.T) {
	for _, c := range []struct {
		reveal, explain string
		want            bool
	}{
		{RevealExplanations, ExplainAnswer, true},
		{RevealExplanations, ExplainFinish, false},
		{RevealMistakes, ExplainAnswer, false},
	} {
		s := Settings{Reveal: c.reveal, Explain: c.explain, Navigation: NavForward}
		if got := s.Feedback(); got != c.want {
			t.Errorf("%s, %s: Feedback = %v, want %v", c.reveal, c.explain, got, c.want)
		}
	}
}

func TestMediaIncludesHintAndExplanation(t *testing.T) {
	name := func(c string) string { return strings.Repeat(c, 64) + ".png" }
	pic := func(c string) json.RawMessage {
		return json.RawMessage(`{"type":"doc","content":[{"type":"image","attrs":{"src":"` + name(c) + `","w":8,"h":6}}]}`)
	}
	tst := Test{Questions: []Question{{
		ID: "q1", Text: pic("a"), Hint: &Hint{Content: pic("c")}, Explanation: pic("d"),
		Options: []Option{{ID: "o1", Image: &Image{Src: name("b"), W: 1, H: 1}}},
	}}}
	if got, want := tst.Media(), []string{name("a"), name("b"), name("c"), name("d")}; !slices.Equal(got, want) {
		t.Fatalf("Media() = %v, want %v", got, want)
	}
}
