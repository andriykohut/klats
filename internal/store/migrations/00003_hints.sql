-- +goose Up
-- The hints each participant opened.
CREATE TABLE hints (
    participant_id TEXT    NOT NULL REFERENCES participants (id) ON DELETE CASCADE,
    question_id    TEXT    NOT NULL,
    opened_at      INTEGER NOT NULL,
    PRIMARY KEY (participant_id, question_id)
);

-- +goose Down
DROP TABLE hints;
