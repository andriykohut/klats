-- +goose Up
-- The questions each participant had checked right after answering them, in a
-- test that shows the explanations then. A checked question takes no more
-- answer changes.
CREATE TABLE checks (
    participant_id TEXT    NOT NULL REFERENCES participants (id) ON DELETE CASCADE,
    question_id    TEXT    NOT NULL,
    checked_at     INTEGER NOT NULL,
    PRIMARY KEY (participant_id, question_id)
);

-- +goose Down
DROP TABLE checks;
