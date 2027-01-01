use std::collections::VecDeque;

const MAX_BEAT_HISTORY: usize = 16;
const MAX_OFFSET_WINDOW: usize = 48;
const MAX_MARKER_HISTORY: usize = 16;
pub const ON_TIME_TOLERANCE_MS: f64 = 35.0;
pub const STUMBLE_OFF_MS: f64 = 90.0;
pub const CHORD_CLUSTER_MS: f64 = 35.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TimingJudgment {
    Early,
    OnTime,
    Late,
}

#[derive(Debug, Clone, Copy)]
pub struct RhythmMarker {
    pub offset_ms: f64,
    pub judgment: TimingJudgment,
}

#[derive(Debug, Clone, Copy, Default)]
pub struct RhythmSummary {
    pub notes_evaluated: usize,
    pub avg_offset_ms: f64,
    pub std_dev_ms: f64,
    pub accuracy_pct: f64,
    pub stumbles: usize,
}

pub struct RhythmEvaluator {
    beat_targets_ms: VecDeque<f64>,
    offsets_ms: VecDeque<f64>,
    markers: VecDeque<RhythmMarker>,
    stumbles: usize,
    consecutive_misses: usize,
    last_hit_ms: Option<f64>,
    pub calibration_offset_ms: f64,
}

impl Default for RhythmEvaluator {
    fn default() -> Self {
        Self {
            beat_targets_ms: VecDeque::with_capacity(MAX_BEAT_HISTORY),
            offsets_ms: VecDeque::with_capacity(MAX_OFFSET_WINDOW),
            markers: VecDeque::with_capacity(MAX_MARKER_HISTORY),
            stumbles: 0,
            consecutive_misses: 0,
            last_hit_ms: None,
            calibration_offset_ms: 0.0,
        }
    }
}

impl RhythmEvaluator {
    pub fn reset(&mut self) {
        self.beat_targets_ms.clear();
        self.offsets_ms.clear();
        self.markers.clear();
        self.stumbles = 0;
        self.consecutive_misses = 0;
        self.last_hit_ms = None;
    }

    pub fn record_beat(&mut self, audible_ms: f64) {
        self.beat_targets_ms.push_back(audible_ms);
        while self.beat_targets_ms.len() > MAX_BEAT_HISTORY {
            self.beat_targets_ms.pop_front();
        }
    }

    pub fn record_note_on(&mut self, native_ms: f64, bpm: u16) -> Option<RhythmMarker> {
        // Cluster chord notes played within CHORD_CLUSTER_MS so a chord counts as 1 rhythmic hit.
        if let Some(prev) = self.last_hit_ms
            && (native_ms - prev).abs() <= CHORD_CLUSTER_MS
        {
            return None;
        }
        if self.beat_targets_ms.is_empty() {
            return None;
        }
        let adjusted = native_ms - self.calibration_offset_ms;
        let beat_period_ms = 60_000.0 / (bpm.max(30) as f64);
        let max_match_window = (beat_period_ms * 0.48).max(110.0);

        let mut best_offset: Option<f64> = None;
        for &target in &self.beat_targets_ms {
            let diff = adjusted - target;
            if diff.abs() <= max_match_window {
                match best_offset {
                    Some(prev) if prev.abs() <= diff.abs() => {}
                    _ => best_offset = Some(diff),
                }
            }
        }

        let offset = best_offset?;
        self.last_hit_ms = Some(native_ms);
        let judgment = if offset.abs() <= ON_TIME_TOLERANCE_MS {
            self.consecutive_misses = 0;
            TimingJudgment::OnTime
        } else if offset < 0.0 {
            if offset.abs() >= STUMBLE_OFF_MS {
                self.consecutive_misses += 1;
                if self.consecutive_misses >= 2 {
                    self.stumbles += 1;
                    self.consecutive_misses = 0;
                }
            } else {
                self.consecutive_misses = 0;
            }
            TimingJudgment::Early
        } else {
            if offset.abs() >= STUMBLE_OFF_MS {
                self.consecutive_misses += 1;
                if self.consecutive_misses >= 2 {
                    self.stumbles += 1;
                    self.consecutive_misses = 0;
                }
            } else {
                self.consecutive_misses = 0;
            }
            TimingJudgment::Late
        };

        self.offsets_ms.push_back(offset);
        while self.offsets_ms.len() > MAX_OFFSET_WINDOW {
            self.offsets_ms.pop_front();
        }
        let marker = RhythmMarker {
            offset_ms: offset,
            judgment,
        };
        self.markers.push_back(marker);
        while self.markers.len() > MAX_MARKER_HISTORY {
            self.markers.pop_front();
        }
        Some(marker)
    }

    pub fn markers(&self) -> &VecDeque<RhythmMarker> {
        &self.markers
    }

    pub fn summary(&self) -> RhythmSummary {
        let n = self.offsets_ms.len();
        if n == 0 {
            return RhythmSummary {
                stumbles: self.stumbles,
                ..Default::default()
            };
        }
        let sum: f64 = self.offsets_ms.iter().sum();
        let mean = sum / n as f64;
        let var: f64 = self
            .offsets_ms
            .iter()
            .map(|&x| (x - mean) * (x - mean))
            .sum::<f64>()
            / n as f64;
        let std_dev = var.sqrt();
        let on_time = self
            .offsets_ms
            .iter()
            .filter(|&&x| x.abs() <= ON_TIME_TOLERANCE_MS)
            .count();
        let accuracy = (on_time as f64 / n as f64) * 100.0;

        RhythmSummary {
            notes_evaluated: n,
            avg_offset_ms: mean,
            std_dev_ms: std_dev,
            accuracy_pct: accuracy,
            stumbles: self.stumbles,
        }
    }

    /// Seed synthetic hits for headless snapshot scenes.
    pub fn seed_demo(&mut self) {
        self.reset();
        let demo: [f64; 12] = [
            -18.0, 6.0, -4.0, 22.0, -45.0, 8.0, -12.0, 3.0, 14.0, -8.0, 52.0, -2.0,
        ];
        for off in demo {
            let judgment = if off.abs() <= ON_TIME_TOLERANCE_MS {
                TimingJudgment::OnTime
            } else if off < 0.0 {
                TimingJudgment::Early
            } else {
                TimingJudgment::Late
            };
            self.offsets_ms.push_back(off);
            self.markers.push_back(RhythmMarker {
                offset_ms: off,
                judgment,
            });
        }
        self.stumbles = 1;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evaluates_on_time_early_late_and_accuracy() {
        let mut eval = RhythmEvaluator::default();
        eval.record_beat(1000.0);
        eval.record_beat(1500.0);
        eval.record_beat(2000.0);

        let m1 = eval.record_note_on(1010.0, 120).expect("match 1");
        assert_eq!(m1.judgment, TimingJudgment::OnTime);

        let m2 = eval.record_note_on(1440.0, 120).expect("match 2");
        assert_eq!(m2.judgment, TimingJudgment::Early);

        let m3 = eval.record_note_on(2050.0, 120).expect("match 3");
        assert_eq!(m3.judgment, TimingJudgment::Late);

        let summary = eval.summary();
        assert_eq!(summary.notes_evaluated, 3);
        assert!((summary.accuracy_pct - (100.0 / 3.0)).abs() < 0.5);
    }

    #[test]
    fn applies_calibration_offset() {
        let mut eval = RhythmEvaluator::default();
        eval.calibration_offset_ms = 20.0;
        eval.record_beat(1000.0);
        let m = eval.record_note_on(1020.0, 120).expect("match");
        assert!(m.offset_ms.abs() < 0.01);
        assert_eq!(m.judgment, TimingJudgment::OnTime);
    }

    #[test]
    fn clusters_chord_notes_into_single_hit() {
        let mut eval = RhythmEvaluator::default();
        eval.record_beat(1000.0);
        assert!(eval.record_note_on(1002.0, 120).is_some());
        assert!(eval.record_note_on(1010.0, 120).is_none());
        assert!(eval.record_note_on(1020.0, 120).is_none());
        assert_eq!(eval.summary().notes_evaluated, 1);
    }
}
