use anomaly_rune_ui::surface::SurfaceLevel;
use anomaly_rune_ui::{Button, ButtonSize, ButtonTone, Paint, Segmented, StatusPill, Tone};
use rune::{Color, El, col, el, row, text};

use crate::state::{KeyboardMode, PianoRange, PianoSize, StudioApp};

const NOTE_NAMES: [&str; 12] = [
    "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B",
];

fn is_black_key(midi: u8) -> bool {
    matches!(midi % 12, 1 | 3 | 6 | 8 | 10)
}

pub fn note_name(midi: u8) -> String {
    let name = NOTE_NAMES[(midi % 12) as usize];
    let octave = (midi as i16 / 12) - 1;
    format!("{name}{octave}")
}

fn active_note_pills(s: &StudioApp, p: Paint) -> El {
    let mut r = row().key("active-notes").gap(4.0).center_y();
    if s.active_notes.is_empty() {
        return r.child(
            text("Toca una tecla MIDI…")
                .key("piano-empty-hint")
                .font(p.meta())
                .color(p.faint()),
        );
    }
    for &midi in s.active_notes.keys().take(8) {
        r = r.child(
            el().key(format!("note-pill-{midi}")).child(
                StatusPill::new(note_name(midi))
                    .tone(Tone::Accent)
                    .compact(true)
                    .build(p),
            ),
        );
    }
    r
}

pub fn view(s: &StudioApp, p: Paint) -> El {
    let dark = p.dark();
    let rule_color = if dark { p.k.light(0.08) } else { p.k.dark_a(0.08) };
    let (low, high) = s.piano_range.bounds();
    let white_count = (low..=high).filter(|&m| !is_black_key(m)).count().max(1);
    let (white_h, black_h) = s.piano_size.heights();
    let black_w_frac = 0.62 / white_count as f32;

    let size_switch = Segmented::new("piano-size", &PianoSize::LABELS, Some(s.piano_size.index()))
        .label("Altura")
        .fit()
        .on_pick(|s: &mut StudioApp, idx, _| {
            if let Some(sz) = PianoSize::from_index(idx) {
                s.piano_size = sz;
            }
        })
        .build(p);

    let range_switch = Segmented::new("piano-range", &PianoRange::LABELS, Some(s.piano_range.index()))
        .label("Rango")
        .fit()
        .on_pick(|s: &mut StudioApp, idx, _| {
            if let Some(r) = PianoRange::from_index(idx) {
                s.piano_range = r;
            }
        })
        .build(p);

    let header = row()
        .key("piano-header")
        .w_full()
        .px(16.0)
        .py(8.0)
        .center_y()
        .justify_between()
        .child(
            row()
                .key("piano-left")
                .gap(12.0)
                .center_y()
                .child(
                    text("PIANO")
                        .key("piano-label")
                        .font(p.tag())
                        .color(p.faint()),
                )
                .child(active_note_pills(s, p)),
        )
        .child(
            row()
                .key("piano-right")
                .gap(8.0)
                .center_y()
                .child(size_switch)
                .child(range_switch)
                .child(
                    Button::new("Ocultar")
                        .size(ButtonSize::Small)
                        .tone(ButtonTone::GhostMuted)
                        .on_press(|s: &mut StudioApp| s.piano_open = false)
                        .build(p),
                ),
        );

    let split_active = s.keyboard_mode == KeyboardMode::Split;
    let dual_active = s.keyboard_mode == KeyboardMode::Dual;

    // White keys row fills 100% of available width
    let mut whites = row()
        .key("piano-whites")
        .w_full()
        .h(white_h)
        .gap(0.0);

    for midi in low..=high {
        if is_black_key(midi) {
            continue;
        }
        let is_on = s.active_notes.contains_key(&midi);
        let in_split_zone = split_active && midi < s.split_point_midi;
        let fill = if is_on {
            if in_split_zone {
                Color::srgb(0x3b_82_f6)
            } else if dual_active {
                Color::srgb(0xa8_55_f7)
            } else {
                p.accent()
            }
        } else if in_split_zone {
            if dark {
                Color::srgb(0x1f_2e_44)
            } else {
                Color::srgb(0xdb_ea_fe)
            }
        } else if dark {
            Color::srgb(0xe8_e8_ec)
        } else {
            Color::srgb(0xff_ff_ff)
        };

        let border = if dark {
            Color::srgb(0x1a_1a_1e)
        } else {
            Color::srgb(0xc8_c8_d0)
        };

        let key_el = el()
            .key(format!("wk-{midi}"))
            .grow(1.0)
            .min_w(0.0)
            .h(white_h)
            .fill(fill)
            .border(0.5, border)
            .radius(2.0);
        whites = whites.child(key_el);
    }

    // Black keys overlay positioned fractionally so they stay dead-center at any width
    let mut white_idx: usize = 0;
    let mut blacks = el()
        .key("piano-blacks")
        .w_full()
        .h(black_h)
        .a11y_hidden();

    for midi in low..=high {
        if !is_black_key(midi) {
            white_idx += 1;
            continue;
        }
        let is_on = s.active_notes.contains_key(&midi);
        let in_split_zone = split_active && midi < s.split_point_midi;
        let fill = if is_on {
            if in_split_zone {
                Color::srgb(0x60_a5_fa)
            } else if dual_active {
                Color::srgb(0xc0_84_fc)
            } else {
                p.accent()
            }
        } else if in_split_zone {
            Color::srgb(0x1e_3a_5f)
        } else {
            Color::srgb(0x18_18_1b)
        };
        let left_frac = (white_idx as f32 - 0.31) / white_count as f32;
        let bk = el()
            .key(format!("bk-{midi}"))
            .w_frac(black_w_frac)
            .h(black_h)
            .radius(2.0)
            .fill(fill)
            .absolute_frac(left_frac, 0.0);
        blacks = blacks.child(bk);
    }

    let keyboard_bed = el()
        .key("keyboard-bed")
        .w_full()
        .h(white_h)
        .child(whites)
        .child(blacks.absolute(0.0, 0.0));

    let rule = el()
        .key("piano-rule")
        .w_full()
        .h(p.hair.max(0.5))
        .fill(rule_color)
        .a11y_hidden();

    let dock = col()
        .key("piano-dock")
        .w_full()
        .fill(SurfaceLevel::Panel.fill(p))
        .child(rule)
        .child(header)
        .child(
            el()
                .key("piano-bed-wrap")
                .w_full()
                .pb(12.0)
                .px(12.0)
                .child(keyboard_bed),
        );

    dock
}
