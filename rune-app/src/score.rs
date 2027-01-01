use anomaly_rune_ui::surface::{self, SurfaceLevel};
use anomaly_rune_ui::{Button, ButtonSize, ButtonTone, Paint, Segmented, StatusPill, Tone};
use rune::{Color, El, col, el, row, text};

use crate::score_model::{
    AccidentalPref, ClefMode, HandSplitMode, StaffClef, assign_clef, detect_chord,
    midi_to_staff_pos, note_label,
};
use crate::state::StudioApp;

const STAFF_LINE_GAP: f32 = 14.0;
const HALF_STEP: f32 = STAFF_LINE_GAP * 0.5;
const STAFF_W: f32 = 640.0;
const TREBLE_BOTTOM_STEP: i32 = 30; // E4
const BASS_BOTTOM_STEP: i32 = 18; // G2

fn render_staff(
    key: &str,
    clef_label: &str,
    bottom_step: i32,
    notes: &[u8],
    pref: AccidentalPref,
    note_color: Color,
    p: Paint,
) -> El {
    let dark = p.dark();
    let line_color = if dark {
        p.k.light(0.20)
    } else {
        p.k.dark_a(0.22)
    };
    let staff_h = STAFF_LINE_GAP * 4.0 + 74.0; // generous room for ledger lines & labels
    let top_line_y = 24.0;

    let mut staff = el()
        .key(key.to_owned())
        .w(STAFF_W)
        .h(staff_h);

    // 5 crisp horizontal staff lines
    for line in 0..5 {
        let y = top_line_y + line as f32 * STAFF_LINE_GAP;
        staff = staff.child(
            el().key(format!("{key}-ln-{line}"))
                .w(STAFF_W)
                .h(1.0)
                .fill(line_color)
                .absolute(0.0, y)
                .a11y_hidden(),
        );
    }

    // Clef marker on the left
    staff = staff.child(
        el().key(format!("{key}-clef"))
            .absolute(12.0, top_line_y + 12.0)
            .child(
                text(clef_label.to_owned())
                    .key(format!("{key}-clef-txt"))
                    .font(p.strong())
                    .color(p.muted()),
            ),
    );

    // Noteheads + ledger lines + labels
    let count = notes.len().max(1);
    let usable_w = STAFF_W - 120.0;
    let step_x = if count > 1 {
        (usable_w / count as f32).min(68.0)
    } else {
        0.0
    };
    let start_x = 96.0 + (usable_w - step_x * (count.saturating_sub(1)) as f32) * 0.5;

    for (idx, &midi) in notes.iter().enumerate() {
        let pos = midi_to_staff_pos(midi, pref);
        let rel_steps = pos.diatonic_step - bottom_step; // 0 = bottom line, 8 = top line
        let y = top_line_y + (8 - rel_steps) as f32 * HALF_STEP;
        let x = start_x + idx as f32 * step_x;

        // Ledger lines above or below staff
        if rel_steps < 0 {
            let mut l = -2;
            while l >= rel_steps {
                let ly = top_line_y + (8 - l) as f32 * HALF_STEP;
                staff = staff.child(
                    el().key(format!("{key}-ll-{idx}-{l}"))
                        .w(24.0)
                        .h(1.0)
                        .fill(line_color)
                        .absolute(x - 12.0, ly)
                        .a11y_hidden(),
                );
                l -= 2;
            }
        } else if rel_steps > 8 {
            let mut l = 10;
            while l <= rel_steps {
                let ly = top_line_y + (8 - l) as f32 * HALF_STEP;
                staff = staff.child(
                    el().key(format!("{key}-lh-{idx}-{l}"))
                        .w(24.0)
                        .h(1.0)
                        .fill(line_color)
                        .absolute(x - 12.0, ly)
                        .a11y_hidden(),
                );
                l += 2;
            }
        }

        if let Some(acc) = pos.accidental {
            staff = staff.child(
                el().key(format!("{key}-acc-{idx}"))
                    .absolute(x - 19.0, y - 8.0)
                    .child(
                        text(acc.to_owned())
                            .key(format!("{key}-acc-t-{idx}"))
                            .font(p.meta())
                            .color(note_color),
                    ),
            );
        }

        // Notehead oval
        staff = staff.child(
            el().key(format!("{key}-nh-{idx}"))
                .w(16.0)
                .h(11.0)
                .radius(5.5)
                .fill(note_color)
                .absolute(x - 8.0, y - 5.5),
        );

        // Micro note name below
        staff = staff.child(
            el().key(format!("{key}-nl-{idx}"))
                .absolute(x - 10.0, staff_h - 14.0)
                .child(
                    text(note_label(midi, pref))
                        .key(format!("{key}-nl-t-{idx}"))
                        .font(p.tag())
                        .color(p.faint()),
                ),
        );
    }

    staff
}

pub fn view(s: &StudioApp, p: Paint) -> El {
    let pref = s.score_accidental_pref;
    let mode = s.score_clef_mode;
    let split = s.score_hand_split;

    // Live MIDI notes, or current measure of imported score when no live keys held
    let display_notes: Vec<u8> = if !s.active_notes.is_empty() {
        s.active_notes.keys().copied().collect()
    } else if let Some(score) = &s.loaded_score {
        score.notes_in_measure(s.score_measure)
    } else {
        Vec::new()
    };

    let chord_text = detect_chord(&display_notes, pref).unwrap_or_else(|| "—".to_string());
    let notes_summary = if display_notes.is_empty() {
        "Toca teclas MIDI o importa un archivo .mid".to_string()
    } else {
        display_notes
            .iter()
            .map(|&m| note_label(m, pref))
            .collect::<Vec<_>>()
            .join(" · ")
    };

    let mut treble_notes = Vec::new();
    let mut bass_notes = Vec::new();
    for &midi in &display_notes {
        match assign_clef(midi, mode, split) {
            StaffClef::Treble => treble_notes.push(midi),
            StaffClef::Bass => bass_notes.push(midi),
        }
    }

    let mut chord_style = p.tabular(p.display());
    chord_style.size = 40.0;
    chord_style.line_height = 46.0;
    chord_style.weight = 600.0;
    chord_style.tracking = -0.8;

    let top_header = row()
        .key("score-head")
        .w_full()
        .center_y()
        .justify_between()
        .child(
            col()
                .key("score-chord-block")
                .gap(2.0)
                .child(
                    text(chord_text)
                        .key("score-chord")
                        .font(chord_style)
                        .color(p.text()),
                )
                .child(
                    text(notes_summary)
                        .key("score-notes-sub")
                        .font(p.meta())
                        .color(p.muted()),
                ),
        )
        .child(
            row()
                .key("score-head-actions")
                .gap(8.0)
                .center_y()
                .child(
                    Button::new("Importar .mid")
                        .size(ButtonSize::Small)
                        .tone(ButtonTone::Primary)
                        .on_press(|s: &mut StudioApp| s.import_score_midi())
                        .build(p),
                )
                .child(
                    Button::new("Limpiar")
                        .size(ButtonSize::Small)
                        .tone(ButtonTone::GhostMuted)
                        .on_press(|s: &mut StudioApp| s.clear_loaded_score())
                        .build(p),
                ),
        );

    let acc_switch = Segmented::new("score-acc", &AccidentalPref::LABELS, Some(pref.index()))
        .label("Alteraciones")
        .fit()
        .on_pick(|s: &mut StudioApp, idx, _| {
            if let Some(a) = AccidentalPref::from_index(idx) {
                s.score_accidental_pref = a;
            }
        })
        .build(p);

    let clef_switch = Segmented::new("score-clef", &ClefMode::LABELS, Some(mode.index()))
        .label("Clave")
        .fit()
        .on_pick(|s: &mut StudioApp, idx, _| {
            if let Some(c) = ClefMode::from_index(idx) {
                s.score_clef_mode = c;
            }
        })
        .build(p);

    let split_switch = Segmented::new("score-split", &HandSplitMode::LABELS, Some(split.index()))
        .label("Split")
        .fit()
        .on_pick(|s: &mut StudioApp, idx, _| {
            if let Some(h) = HandSplitMode::from_index(idx) {
                s.score_hand_split = h;
            }
        })
        .build(p);

    let mut controls = row()
        .key("score-controls")
        .w_full()
        .center_y()
        .justify_between()
        .child(
            row()
                .key("score-controls-left")
                .gap(12.0)
                .center_y()
                .child(acc_switch)
                .child(clef_switch)
                .child(split_switch),
        );

    if let Some(score) = &s.loaded_score {
        let total = score.total_measures();
        controls = controls.child(
            row()
                .key("score-measure-nav")
                .gap(6.0)
                .center_y()
                .child(
                    StatusPill::new(format!("{} · c. {}/{}", score.name, s.score_measure + 1, total))
                        .tone(Tone::Neutral)
                        .compact(true)
                        .tabular(true)
                        .build(p),
                )
                .child(
                    Button::new("‹")
                        .size(ButtonSize::Small)
                        .tone(ButtonTone::Neutral)
                        .on_press(|s: &mut StudioApp| s.nudge_score_measure(-1))
                        .build(p),
                )
                .child(
                    Button::new("›")
                        .size(ButtonSize::Small)
                        .tone(ButtonTone::Neutral)
                        .on_press(|s: &mut StudioApp| s.nudge_score_measure(1))
                        .build(p),
                ),
        );
    }

    let mut staves = col().key("grand-staff").gap(20.0).center();
    if mode != ClefMode::Bass {
        staves = staves.child(render_staff(
            "staff-treble",
            "SOL",
            TREBLE_BOTTOM_STEP,
            &treble_notes,
            pref,
            p.accent(),
            p,
        ));
    }
    if mode != ClefMode::Treble {
        staves = staves.child(render_staff(
            "staff-bass",
            "FA",
            BASS_BOTTOM_STEP,
            &bass_notes,
            pref,
            Color::srgb(0x3b_82_f6),
            p,
        ));
    }

    let staff_card = surface::apply(
        col()
            .key("score-card")
            .w_full()
            .padding(24.0)
            .center()
            .child(staves),
        p,
        SurfaceLevel::Card,
        p.m.radii.lg,
    );

    col()
        .key("score-view")
        .grow(1.0)
        .w_full()
        .items_center()
        .py(28.0)
        .px(32.0)
        .child(
            col()
                .key("score-inner")
                .w_full()
                .max_w(760.0)
                .gap(16.0)
                .child(top_header)
                .child(controls)
                .child(staff_card),
        )
}
