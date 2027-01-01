use anomaly_rune_ui::surface::{self, SurfaceLevel};
use anomaly_rune_ui::{Button, ButtonSize, ButtonTone, Paint, StatusPill, Tone};
use rune::{El, col, el, row, text};

use crate::state::StudioApp;

fn stat_card(key: &str, label: &str, value: String, p: Paint) -> El {
    let mut val_style = p.tabular(p.display());
    val_style.size = 28.0;
    val_style.line_height = 34.0;
    val_style.weight = 600.0;

    surface::apply(
        col()
            .key(key.to_owned())
            .grow(1.0)
            .min_w(0.0)
            .padding(16.0)
            .gap(4.0)
            .child(
                text(label.to_owned())
                    .key(format!("{key}-lbl"))
                    .font(p.tag())
                    .color(p.faint()),
            )
            .child(
                text(value)
                    .key(format!("{key}-val"))
                    .font(val_style)
                    .color(p.text()),
            ),
        p,
        SurfaceLevel::Card,
        p.m.radii.lg,
    )
}

fn format_duration(total_seconds: i64) -> String {
    let mins = total_seconds.max(0) / 60;
    let hours = mins / 60;
    let rem_mins = mins % 60;
    if hours > 0 {
        format!("{hours}h {rem_mins}m")
    } else {
        format!("{mins} min")
    }
}

pub fn view(s: &StudioApp, p: Paint) -> El {
    let dark = p.dark();
    let rule_color = if dark { p.k.light(0.08) } else { p.k.dark_a(0.08) };

    let mut user_btns = row().key("user-switcher").gap(6.0).center_y();
    for user in &s.practice_users {
        let name = user.clone();
        let active = user == &s.active_user;
        user_btns = user_btns.child(
            Button::new(user.clone())
                .size(ButtonSize::Small)
                .tone(if active {
                    ButtonTone::Neutral
                } else {
                    ButtonTone::GhostMuted
                })
                .on_press(move |s: &mut StudioApp| s.select_user(name.clone()))
                .build(p),
        );
    }

    let header = row()
        .key("prog-header")
        .w_full()
        .center_y()
        .justify_between()
        .child(
            text("Progreso")
                .key("prog-title")
                .font(p.title())
                .color(p.text()),
        )
        .child(
            row()
                .key("prog-header-right")
                .gap(8.0)
                .center_y()
                .child(user_btns)
                .child(
                    Button::new("Actualizar")
                        .size(ButtonSize::Small)
                        .tone(ButtonTone::Ghost)
                        .on_press(|s: &mut StudioApp| s.reload_progress_from_db())
                        .build(p),
                ),
        );

    let avg_acc = if s.midi_sessions.is_empty() {
        "—".to_string()
    } else {
        let sum: i64 = s.midi_sessions.iter().map(|m| m.accuracy_pct).sum();
        format!("{}%", sum / s.midi_sessions.len() as i64)
    };

    let stats_row = row()
        .key("prog-stats")
        .w_full()
        .gap(12.0)
        .child(stat_card(
            "st-time",
            "TIEMPO TOTAL",
            format_duration(s.progress_total_seconds),
            p,
        ))
        .child(stat_card(
            "st-pom",
            "POMODOROS",
            format!("{}", s.progress_total_pomodoros),
            p,
        ))
        .child(stat_card(
            "st-midi",
            "SESIONES MIDI",
            format!("{}", s.midi_sessions.len()),
            p,
        ))
        .child(stat_card("st-acc", "PRECISIÓN MEDIA", avg_acc, p));

    // Recent MIDI sessions card
    let mut midi_list = col().key("prog-midi-list").w_full().gap(0.0);
    if s.midi_sessions.is_empty() {
        midi_list = midi_list.child(
            col()
                .key("prog-midi-empty")
                .w_full()
                .padding(20.0)
                .center()
                .child(
                    text("Aún no hay sesiones MIDI guardadas")
                        .key("prog-midi-empty-txt")
                        .font(p.meta())
                        .color(p.muted()),
                ),
        );
    } else {
        for (idx, row_item) in s.midi_sessions.iter().take(6).enumerate() {
            if idx > 0 {
                midi_list = midi_list.child(
                    el().key(format!("pm-sep-{idx}"))
                        .w_full()
                        .h(p.hair.max(0.5))
                        .fill(rule_color)
                        .a11y_hidden(),
                );
            }
            let transport_lbl = row_item.transport.as_deref().unwrap_or("midi");
            let t_tone = match transport_lbl {
                "usb" => Tone::Success,
                "ble-5ms" => Tone::Warning,
                _ => Tone::Muted,
            };
            midi_list = midi_list.child(
                row()
                    .key(format!("pm-row-{idx}"))
                    .w_full()
                    .px(16.0)
                    .py(10.0)
                    .center_y()
                    .justify_between()
                    .child(
                        row()
                            .key(format!("pm-left-{idx}"))
                            .gap(10.0)
                            .center_y()
                            .child(
                                text(format!("{} BPM", row_item.bpm))
                                    .key(format!("pm-bpm-{idx}"))
                                    .font(p.tabular(p.strong()))
                                    .color(p.text()),
                            )
                            .child(
                                text(format!("{} notas", row_item.notes_evaluated))
                                    .key(format!("pm-notes-{idx}"))
                                    .font(p.tabular(p.meta()))
                                    .color(p.muted()),
                            )
                            .child(
                                el().key(format!("pm-tr-wrap-{idx}")).child(
                                    StatusPill::new(transport_lbl)
                                        .tone(t_tone)
                                        .compact(true)
                                        .build(p),
                                ),
                            ),
                    )
                    .child(
                        row()
                            .key(format!("pm-right-{idx}"))
                            .gap(10.0)
                            .center_y()
                            .child(
                                text(format!("{:+} ms", row_item.avg_offset_ms))
                                    .key(format!("pm-off-{idx}"))
                                    .font(p.tabular(p.meta()))
                                    .color(p.muted()),
                            )
                            .child(
                                text(format!("{}%", row_item.accuracy_pct))
                                    .key(format!("pm-acc-{idx}"))
                                    .font(p.tabular(p.strong()))
                                    .color(p.text()),
                            ),
                    ),
            );
        }
    }

    let midi_card = col()
        .key("prog-midi-section")
        .w_full()
        .gap(8.0)
        .child(
            text("SESIONES MIDI RECIENTES")
                .key("prog-midi-hdr")
                .font(p.tag())
                .color(p.faint()),
        )
        .child(surface::apply(midi_list, p, SurfaceLevel::Card, p.m.radii.lg));

    col()
        .key("progress-view")
        .grow(1.0)
        .w_full()
        .items_center()
        .py(28.0)
        .px(32.0)
        .child(
            col()
                .key("progress-inner")
                .w_full()
                .max_w(760.0)
                .gap(16.0)
                .child(header)
                .child(stats_row)
                .child(midi_card),
        )
}
