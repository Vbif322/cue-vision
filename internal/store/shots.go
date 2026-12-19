package store

import (
	"context"
	"encoding/json"
	"fmt"
	"time"
)

// Shot — удар, собранный из shot_start, cue_strike и shot_end.
type Shot struct {
	ID         int64  `json:"id" db:"id"`
	SessionID  int64  `json:"session_id" db:"session_id"`
	TrainingID *int64 `json:"training_id,omitempty" db:"training_id"`
	ShotNo     int    `json:"shot_no" db:"shot_no"`
	Status     string `json:"status" db:"status"`
	// RejectReason — почему удар не признан игровым (status = rejected).
	RejectReason     *string   `json:"reject_reason,omitempty" db:"reject_reason"`
	TStart           float64   `json:"t_start" db:"t_start"`
	TEnd             *float64  `json:"t_end,omitempty" db:"t_end"`
	StartedAt        time.Time `json:"started_at" db:"started_at"`
	Duration         *float64  `json:"duration,omitempty" db:"duration"`
	CueBall          *string   `json:"cue_ball,omitempty" db:"cue_ball"`
	CueX             *float64  `json:"cue_x,omitempty" db:"cue_x"`
	CueY             *float64  `json:"cue_y,omitempty" db:"cue_y"`
	CueDirection     *float64  `json:"cue_direction,omitempty" db:"cue_direction"`
	CueSpeed         *float64  `json:"cue_speed,omitempty" db:"cue_speed"`
	CueSource        *string   `json:"cue_source,omitempty" db:"cue_source"`
	FirstContact     *string   `json:"first_contact,omitempty" db:"first_contact"`
	Contacts         []string  `json:"contacts" db:"contacts"`
	Cushions         int       `json:"cushions" db:"cushions"`
	Pocketed         []string  `json:"pocketed" db:"pocketed"`
	ObjectPotted     int       `json:"object_potted" db:"object_potted"`
	CuePotted        bool      `json:"cue_potted" db:"cue_potted"`
	CutAngle         *float64  `json:"cut_angle,omitempty" db:"cut_angle"`
	CueToObject      *float64  `json:"cue_to_object,omitempty" db:"cue_to_object"`
	ObjectToPocket   *float64  `json:"object_to_pocket,omitempty" db:"object_to_pocket"`
	Obstructed       *bool     `json:"obstructed,omitempty" db:"obstructed"`
	NearMissBall     *string   `json:"near_miss_ball,omitempty" db:"near_miss_ball"`
	NearMissPocket   *string   `json:"near_miss_pocket,omitempty" db:"near_miss_pocket"`
	NearMissDistance *float64  `json:"near_miss_distance,omitempty" db:"near_miss_distance"`
	NearMissSide     *string   `json:"near_miss_side,omitempty" db:"near_miss_side"`
	NearMissConf     *float64  `json:"near_miss_conf,omitempty" db:"near_miss_conf"`
	TargetBall       *string   `json:"target_ball,omitempty" db:"target_ball"`
	TargetPocket     *string   `json:"target_pocket,omitempty" db:"target_pocket"`
	Outcome          *string   `json:"outcome,omitempty" db:"outcome"`
	Success          *bool     `json:"success,omitempty" db:"success"`
	Conf             *float64  `json:"conf,omitempty" db:"conf"`
}

const shotSelect = `
SELECT id, session_id, training_id, shot_no, status, reject_reason, t_start, t_end, started_at, duration,
       cue_ball, cue_x, cue_y, cue_direction, cue_speed, cue_source,
       first_contact, contacts, cushions, pocketed, object_potted, cue_potted,
       cut_angle, cue_to_object, object_to_pocket, obstructed,
       near_miss_ball, near_miss_pocket, near_miss_distance, near_miss_side, near_miss_conf,
       target_ball, target_pocket, outcome, success, conf
FROM shots`

// ListSessionShots возвращает удары сессии по порядку.
func (s *Store) ListSessionShots(ctx context.Context, sessionID int64, page Page) ([]Shot, error) {
	return s.listShots(ctx, "session_id", sessionID, page)
}

// ListTrainingShots возвращает удары тренировки по порядку.
func (s *Store) ListTrainingShots(ctx context.Context, trainingID int64, page Page) ([]Shot, error) {
	return s.listShots(ctx, "training_id", trainingID, page)
}

func (s *Store) listShots(ctx context.Context, column string, id int64, page Page) ([]Shot, error) {
	q := fmt.Sprintf("%s WHERE %s = $1 ORDER BY started_at, id LIMIT $2 OFFSET $3", shotSelect, column)
	return many[Shot](s.pool.Query(ctx, q, id, page.Limit, page.Offset))
}

// Pot — падение шара в лузу.
type Pot struct {
	Ball       string    `json:"ball" db:"ball"`
	Pocket     *string   `json:"pocket,omitempty" db:"pocket"`
	EntrySpeed *float64  `json:"entry_speed,omitempty" db:"entry_speed"`
	IsCue      bool      `json:"is_cue" db:"is_cue"`
	T          float64   `json:"t" db:"t"`
	OccurredAt time.Time `json:"occurred_at" db:"occurred_at"`
}

// ShotDetail — удар вместе с падениями и событиями, из которых он сложился.
type ShotDetail struct {
	Shot
	Pots   []Pot         `json:"pots"`
	Events []StoredEvent `json:"events"`
}

// GetShot возвращает удар с его событиями в порядке времени.
func (s *Store) GetShot(ctx context.Context, id int64) (ShotDetail, error) {
	shot, err := one[Shot](s.pool.Query(ctx, shotSelect+" WHERE id = $1", id))
	if err != nil {
		return ShotDetail{}, err
	}
	pots, err := many[Pot](s.pool.Query(ctx,
		`SELECT ball, pocket, entry_speed, is_cue, t, occurred_at FROM pots WHERE shot_id = $1 ORDER BY t, id`, id))
	if err != nil {
		return ShotDetail{}, err
	}
	events, err := many[StoredEvent](s.pool.Query(ctx, eventSelect+" WHERE shot_id = $1 ORDER BY t, id", id))
	if err != nil {
		return ShotDetail{}, err
	}
	return ShotDetail{Shot: shot, Pots: pots, Events: events}, nil
}

// ShotReplay — траектории шаров удара для виртуального повтора (shot_replay
// детектора, EVENTS.md §4.6) вместе с геометрией стола сессии.
type ShotReplay struct {
	ShotID int64 `json:"shot_id" db:"shot_id"`
	ShotNo int   `json:"shot_no" db:"shot_no"`
	// Table — последний table_calibrated / table_recalibrated сессии: лузы,
	// диаметр шара и пропорции поля. Пусто, если детектор их не прислал.
	Table json.RawMessage `json:"table" db:"table"`
	// Replay — событие shot_replay как пришло.
	Replay json.RawMessage `json:"replay" db:"replay"`
}

// GetShotReplay возвращает повтор удара. Событие повтора приходит после shot_end и
// к удару не привязано, поэтому ищется по номеру удара в его сессии. Нет удара или
// детектор не присылал повтор — ErrNotFound.
func (s *Store) GetShotReplay(ctx context.Context, shotID int64) (ShotReplay, error) {
	return one[ShotReplay](s.pool.Query(ctx, `
SELECT sh.id AS shot_id, sh.shot_no, se.calibration AS "table", e.payload AS replay
FROM shots sh
JOIN sessions se ON se.id = sh.session_id
JOIN LATERAL (
    SELECT payload FROM events
    WHERE session_id = sh.session_id AND type = 'shot_replay'
      AND payload->>'shot' = sh.shot_no::text
    ORDER BY id DESC LIMIT 1
) e ON true
WHERE sh.id = $1`, shotID))
}

// ListTrainingReplays возвращает повторы всех ударов тренировки в порядке ударов.
// Удары, для которых детектор повтор не присылал, в выдачу не входят.
//
// Номер удара лежит внутри payload, индекса по нему нет, поэтому события сессий
// тренировки читаются один раз (MATERIALIZED): поиск повтора отдельно для каждого
// удара перебирал бы их все заново, и время росло бы как квадрат числа ударов.
func (s *Store) ListTrainingReplays(ctx context.Context, trainingID int64) ([]ShotReplay, error) {
	return many[ShotReplay](s.pool.Query(ctx, `
WITH replays AS MATERIALIZED (
    SELECT DISTINCT ON (session_id, payload->>'shot')
           session_id, payload->>'shot' AS shot_no, payload
    FROM events
    WHERE type = 'shot_replay'
      AND session_id IN (SELECT session_id FROM shots WHERE training_id = $1)
    ORDER BY session_id, payload->>'shot', id DESC
)
SELECT sh.id AS shot_id, sh.shot_no, se.calibration AS "table", r.payload AS replay
FROM shots sh
JOIN sessions se ON se.id = sh.session_id
JOIN replays r ON r.session_id = sh.session_id AND r.shot_no = sh.shot_no::text
WHERE sh.training_id = $1
ORDER BY sh.started_at, sh.id`, trainingID))
}
