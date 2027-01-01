use std::collections::VecDeque;

pub const BLE_LATTICE_STEP_MS: f64 = 5.0;
pub const BLE_LATTICE_TOLERANCE_MS: f64 = 0.35;
pub const BLE_LATTICE_MIN_GAP_MS: f64 = 2.0;
pub const BLE_LATTICE_MAX_GAP_MS: f64 = 45.0;
pub const BLE_LATTICE_MIN_SAMPLES: usize = 20;
pub const BLE_LATTICE_MAX_WINDOW: usize = 60;
pub const BLE_LATTICE_RATIO_THRESHOLD: f64 = 0.99;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum MidiTransportKind {
    #[default]
    Unknown,
    Usb,
    Ble5ms,
}

impl MidiTransportKind {
    pub fn label(self) -> &'static str {
        match self {
            Self::Unknown => "MIDI",
            Self::Usb => "USB",
            Self::Ble5ms => "BLE · 5 ms",
        }
    }

    #[allow(dead_code)]
    pub fn as_db_str(self) -> &'static str {
        match self {
            Self::Unknown => "unknown",
            Self::Usb => "usb",
            Self::Ble5ms => "ble-5ms",
        }
    }
}

pub struct TimingLatticeTracker {
    last_timestamp_ms: Option<f64>,
    gaps_ms: VecDeque<f64>,
}

impl Default for TimingLatticeTracker {
    fn default() -> Self {
        Self {
            last_timestamp_ms: None,
            gaps_ms: VecDeque::with_capacity(BLE_LATTICE_MAX_WINDOW),
        }
    }
}

impl TimingLatticeTracker {
    pub fn reset(&mut self) {
        self.last_timestamp_ms = None;
        self.gaps_ms.clear();
    }

    pub fn record(&mut self, timestamp_ms: f64) -> MidiTransportKind {
        if !timestamp_ms.is_finite() {
            return self.classify();
        }
        if let Some(last) = self.last_timestamp_ms {
            let gap = timestamp_ms - last;
            if (BLE_LATTICE_MIN_GAP_MS..=BLE_LATTICE_MAX_GAP_MS).contains(&gap) {
                self.gaps_ms.push_back(gap);
                while self.gaps_ms.len() > BLE_LATTICE_MAX_WINDOW {
                    self.gaps_ms.pop_front();
                }
            }
        }
        self.last_timestamp_ms = Some(timestamp_ms);
        self.classify()
    }

    pub fn classify(&self) -> MidiTransportKind {
        if self.gaps_ms.len() < BLE_LATTICE_MIN_SAMPLES {
            return MidiTransportKind::Unknown;
        }
        let aligned = self
            .gaps_ms
            .iter()
            .filter(|&&gap| {
                let nearest = (gap / BLE_LATTICE_STEP_MS).round() * BLE_LATTICE_STEP_MS;
                (gap - nearest).abs() <= BLE_LATTICE_TOLERANCE_MS
            })
            .count();
        let ratio = aligned as f64 / self.gaps_ms.len() as f64;
        if ratio >= BLE_LATTICE_RATIO_THRESHOLD {
            MidiTransportKind::Ble5ms
        } else {
            MidiTransportKind::Usb
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_ble_5ms_lattice() {
        let mut tracker = TimingLatticeTracker::default();
        let mut ts = 0.0;
        let mut last = MidiTransportKind::Unknown;
        for i in 0..25 {
            ts += if i % 2 == 0 { 10.0 } else { 15.0 };
            last = tracker.record(ts);
        }
        assert_eq!(last, MidiTransportKind::Ble5ms);
    }

    #[test]
    fn detects_usb_non_lattice() {
        let mut tracker = TimingLatticeTracker::default();
        let mut ts = 0.0;
        let mut last = MidiTransportKind::Unknown;
        for i in 0..25 {
            ts += 8.3 + (i % 5) as f64 * 1.37;
            last = tracker.record(ts);
        }
        assert_eq!(last, MidiTransportKind::Usb);
    }
}
