use anomaly_rune_ui::surface::{self, SurfaceLevel};
use anomaly_rune_ui::{
    Button, ButtonSize, ButtonTone, Paint, Segmented, StatusPill, Tone,
};
use rune::{Color, El, Tx, col, el, row, text};

use crate::rhythm_eval::TimingJudgment;
use crate::state::{
    Accent, GAP_PATTERNS, MetronomeEngine, MetronomeSound, SUBDIVISIONS, StudioApp, TEMPO_PRESETS,
    TimeSignature, TimerMode,
};

fn beat_dots(s: &StudioApp, p: Paint) -> El {
    let dark = p.dark();
    let beats = s.time_signature.beats as usize;
    let mut r = row().key("beat-dots").gap(14.0).center_y();

    for i in 0..beats {
        let accent = s.accents.get(i).copied().unwrap_or(Accent::Normal);
        let is_active =
            s.playing && s.beat_flash_active && s.current_beat == Some(i as u32) && !s.is_gap_bar;
        let size = match (accent, is_active) {
            (Accent::Accent, true) => 22.0,
            (Accent::Accent, false) => 16.0,
            (Accent::Mute, _) => 10.0,
            (Accent::Normal, true) => 18.0,
            (Accent::Normal, false) => 13.0,
        };

        let fill = match (accent, is_active) {
            (Accent::Mute, _) => {
                if dark {
                    p.k.light(0.10)
                } else {
                    p.k.dark_a(0.10)
                }
            }
            (Accent::Accent, true) => p.accent(),
            (Accent::Normal, true) => p.text(),
            (Accent::Accent, false) => {
                if dark {
                    p.k.light(0.38)
                } else {
                    p.k.dark_a(0.35)
                }
            }
            (Accent::Normal, false) => {
                if dark {
                    p.k.light(0.18)
                } else {
                    p.k.dark_a(0.18)
                }
            }
        };

        let dot = el()
            .key(format!("beat-dot-{i}"))
            .w(size)
            .h(size)
            .radius(size * 0.5)
            .fill(fill);

        let slot = el()
            .key(format!("beat-slot-{i}"))
            .w(28.0)
            .h(28.0)
            .center()
            .on_press(move |s: &mut StudioApp| s.cycle_accent(i))
            .child(dot);

        r = r.child(slot);
    }

    r
}

fn tempo_presets_row(s: &StudioApp, p: Paint) -> El {
    let mut r = row().key("tempo-presets").gap(6.0).center_y();
    for preset in TEMPO_PRESETS {
        let is_current = s.bpm == preset;
        let btn = Button::new(preset.to_string())
            .size(ButtonSize::Small)
            .tone(if is_current {
                ButtonTone::Neutral
            } else {
                ButtonTone::GhostMuted
            })
            .on_press(move |s: &mut StudioApp| s.set_bpm(preset))
            .build(p);
        r = r.child(btn);
    }
    r
}

fn control_strip(s: &StudioApp, p: Paint) -> El {
    let ts_switch = Segmented::new(
        "time-sig",
        &TimeSignature::LABELS,
        Some(s.time_signature.index()),
    )
    .label("Compás")
    .fit()
    .on_pick(|s: &mut StudioApp, idx, _| {
        if let Some(ts) = TimeSignature::from_index(idx) {
            s.set_time_signature(ts);
        }
    })
    .build(p);

    let sub_labels = ["1", "2", "3", "4"];
    let sub_idx = SUBDIVISIONS
        .iter()
        .position(|&v| v == s.subdivision)
        .unwrap_or(0);
    let sub_switch = Segmented::new("subdivision", &sub_labels, Some(sub_idx))
        .label("Subdivisión")
        .fit()
        .on_pick(|s: &mut StudioApp, idx, _| {
            if let Some(&sub) = SUBDIVISIONS.get(idx) {
                s.set_subdivision(sub);
            }
        })
        .build(p);

    let gap_labels = ["Off", "1", "2", "3"];
    let gap_idx = GAP_PATTERNS
        .iter()
        .position(|&v| v == s.gap_pattern)
        .unwrap_or(0);
    let gap_switch = Segmented::new("gap-pattern", &gap_labels, Some(gap_idx))
        .label("Silencio")
        .fit()
        .on_pick(|s: &mut StudioApp, idx, _| {
            if let Some(&gap) = GAP_PATTERNS.get(idx) {
                s.set_gap_pattern(gap);
            }
        })
        .build(p);

    let sound_switch = Segmented::new("sound", &MetronomeSound::LABELS, Some(s.sound.index()))
        .label("Sonido")
        .fit()
        .on_pick(|s: &mut StudioApp, idx, _| {
            if let Some(snd) = MetronomeSound::from_index(idx) {
                s.set_sound(snd);
            }
        })
        .build(p);

    let mute_btn = Button::new(if s.muted { "Silenciado" } else { "Audio" })
        .size(ButtonSize::Small)
        .tone(if s.muted {
            ButtonTone::Danger
        } else {
            ButtonTone::Ghost
        })
        .on_press(|s: &mut StudioApp| s.toggle_mute())
        .build(p);

    let labeled = |key: &str, title: &str, control: El| {
        col()
            .key(key.to_owned())
            .gap(4.0)
            .child(
                text(title.to_owned())
                    .key(format!("{key}-label"))
                    .font(p.tag())
                    .color(p.faint()),
            )
            .child(control)
    };

    let engine_switch = Segmented::new(
        "metronome-engine",
        &MetronomeEngine::LABELS,
        Some(s.metronome_engine.index()),
    )
    .label("Motor")
    .fit()
    .on_pick(|s: &mut StudioApp, idx, tx: &mut Tx| {
        if let Some(eng) = MetronomeEngine::from_index(idx) {
            s.set_metronome_engine(eng, tx);
        }
    })
    .build(p);

    let card = row()
        .key("control-strip")
        .px(16.0)
        .py(10.0)
        .gap(14.0)
        .flex_wrap()
        .justify_center()
        .center_y()
        .child(labeled("ctl-engine", "MOTOR", engine_switch))
        .child(labeled("ctl-ts", "COMPÁS", ts_switch))
        .child(labeled("ctl-sub", "SUBDIV.", sub_switch))
        .child(labeled("ctl-gap", "GAP", gap_switch))
        .child(labeled("ctl-sound", "SONIDO", sound_switch))
        .child(mute_btn);

    surface::apply(card, p, SurfaceLevel::Card, p.m.radii.lg)
}

fn pomodoro_pill(s: &StudioApp, p: Paint) -> El {
    let mode_switch = Segmented::new("timer-mode", &TimerMode::LABELS, Some(s.timer.mode.index()))
        .label("Modo")
        .fit()
        .on_pick(|s: &mut StudioApp, idx, _| {
            if let Some(mode) = TimerMode::from_index(idx) {
                s.set_timer_mode(mode);
            }
        })
        .build(p);

    let mut clock_style = p.tabular(p.strong());
    clock_style.size = 18.0;

    let clock_label = text(s.timer.display_text())
        .key("timer-clock")
        .font(clock_style)
        .color(if s.timer.running { p.text() } else { p.muted() });

    let toggle_btn = Button::new(if s.timer.running { "Pausar" } else { "Iniciar" })
        .size(ButtonSize::Small)
        .tone(ButtonTone::Neutral)
        .on_press(|s: &mut StudioApp, tx: &mut Tx| s.toggle_timer(tx))
        .build(p);

    let reset_btn = Button::new("Reiniciar")
        .size(ButtonSize::Small)
        .tone(ButtonTone::GhostMuted)
        .on_press(|s: &mut StudioApp, tx: &mut Tx| s.reset_timer(tx))
        .build(p);

    let mut r = row()
        .key("pomodoro-pill")
        .px(14.0)
        .py(8.0)
        .gap(12.0)
        .center_y()
        .child(mode_switch)
        .child(clock_label)
        .child(toggle_btn)
        .child(reset_btn);

    if s.timer.pomodoros_done > 0 {
        r = r.child(
            StatusPill::new(format!("{} pom.", s.timer.pomodoros_done))
                .tone(Tone::Success)
                .compact(true)
                .tabular(true)
                .build(p),
        );
    }

    surface::apply(r, p, SurfaceLevel::Card, 999.0)
}

fn rhythm_band(s: &StudioApp, p: Paint) -> El {
    let summary = s.rhythm.summary();
    let dyn_summary = s.replay.summarize_dynamics();
    let dark = p.dark();

    let bar_w = 240.0;
    let track_bg = if dark { p.k.light(0.08) } else { p.k.dark_a(0.08) };
    let center_bg = Color::srgb(0x22_c5_5e).alpha(0.22);

    let mut timeline = el()
        .key("rhythm-track")
        .w(bar_w)
        .h(18.0)
        .radius(9.0)
        .fill(track_bg)
        .child(
            el().key("rhythm-ontime-zone")
                .w_frac(35.0 / 100.0)
                .h(18.0)
                .radius(9.0)
                .fill(center_bg)
                .absolute_frac(0.5 - (35.0 / 200.0), 0.0),
        )
        .child(
            el().key("rhythm-center-line")
                .w(1.5)
                .h(18.0)
                .fill(Color::srgb(0x22_c5_5e).alpha(0.8))
                .absolute_frac(0.5, 0.0),
        );

    for (idx, marker) in s.rhythm.markers().iter().enumerate() {
        let clamped = (marker.offset_ms / 100.0).clamp(-1.0, 1.0) as f32;
        let x_frac = 0.5 + clamped * 0.46;
        let dot_color = match marker.judgment {
            TimingJudgment::OnTime => Color::srgb(0x22_c5_5e),
            TimingJudgment::Early => Color::srgb(0x3b_82_f6),
            TimingJudgment::Late => Color::srgb(0xf5_9e_0b),
        };
        timeline = timeline.child(
            el().key(format!("rm-{idx}"))
                .w(6.0)
                .h(6.0)
                .radius(3.0)
                .fill(dot_color)
                .absolute_frac(x_frac, 0.33),
        );
    }

    let acc_text = if summary.notes_evaluated > 0 {
        format!("{:.0}%", summary.accuracy_pct)
    } else {
        "—".to_string()
    };
    let offset_text = if summary.notes_evaluated > 0 {
        format!("{:+.0} ms", summary.avg_offset_ms)
    } else {
        "0 ms".to_string()
    };
    let dyn_text = if dyn_summary.note_count > 0 {
        let legato = dyn_summary
            .avg_legato_overlap_ms
            .map(|v| format!(" · {:+.0}ms leg", v))
            .unwrap_or_default();
        format!(
            "vel {:.0} (±{:.0}%){legato}",
            dyn_summary.mean_velocity, dyn_summary.velocity_cv_pct
        )
    } else {
        "sin notas".to_string()
    };

    let mut stats = row()
        .key("rhythm-stats")
        .gap(12.0)
        .center_y()
        .child(
            text(acc_text)
                .key("rhythm-acc")
                .font(p.tabular(p.strong()))
                .color(p.text()),
        )
        .child(
            text(offset_text)
                .key("rhythm-off")
                .font(p.tabular(p.meta()))
                .color(p.muted()),
        )
        .child(
            text(dyn_text)
                .key("rhythm-dyn")
                .font(p.tabular(p.meta()))
                .color(p.faint()),
        );

    if summary.stumbles > 0 {
        stats = stats.child(
            StatusPill::new(format!("{} trop.", summary.stumbles))
                .tone(Tone::Warning)
                .compact(true)
                .tabular(true)
                .build(p),
        );
    }

    let actions = row()
        .key("replay-actions")
        .gap(6.0)
        .center_y()
        .child(
            Button::new(if s.replay_playing { "Stop" } else { "Replay" })
                .size(ButtonSize::Small)
                .tone(ButtonTone::Neutral)
                .on_press(|s: &mut StudioApp| {
                    if s.replay_playing {
                        s.stop_replay();
                    } else {
                        s.play_replay();
                    }
                })
                .build(p),
        )
        .child(
            Button::new(".mid")
                .size(ButtonSize::Small)
                .tone(ButtonTone::Ghost)
                .on_press(|s: &mut StudioApp| s.export_replay_midi())
                .build(p),
        )
        .child(
            Button::new("Guardar")
                .size(ButtonSize::Small)
                .tone(ButtonTone::Ghost)
                .on_press(|s: &mut StudioApp| s.save_midi_session())
                .build(p),
        )
        .child(
            Button::new("Limpiar")
                .size(ButtonSize::Small)
                .tone(ButtonTone::GhostMuted)
                .on_press(|s: &mut StudioApp| s.clear_rhythm_and_replay())
                .build(p),
        );

    let band = row()
        .key("rhythm-band")
        .px(14.0)
        .py(9.0)
        .gap(14.0)
        .center_y()
        .child(timeline)
        .child(stats)
        .child(actions);

    surface::apply(band, p, SurfaceLevel::Card, p.m.radii.lg)
}

pub fn view(s: &StudioApp, p: Paint) -> El {
    let mut bpm_style = p.tabular(p.display());
    bpm_style.size = 112.0;
    bpm_style.line_height = 118.0;
    bpm_style.weight = 600.0;
    bpm_style.tracking = -2.2;

    let meta_line = if s.is_gap_bar {
        "Compás en silencio · gap trainer".to_string()
    } else if s.subdivision > 1 {
        format!(
            "BPM · {} · ×{}",
            s.time_signature.label(),
            s.subdivision
        )
    } else {
        format!("BPM · {}", s.time_signature.label())
    };

    let transport = row()
        .key("bpm-controls")
        .gap(8.0)
        .center_y()
        .child(
            Button::new("−5")
                .size(ButtonSize::Small)
                .tone(ButtonTone::Ghost)
                .on_press(|s: &mut StudioApp| s.nudge_bpm(-5))
                .build(p),
        )
        .child(
            Button::new("−")
                .size(ButtonSize::Regular)
                .tone(ButtonTone::Neutral)
                .on_press(|s: &mut StudioApp| s.nudge_bpm(-1))
                .build(p),
        )
        .child(
            Button::new(if s.playing { "Detener" } else { "Iniciar" })
                .size(ButtonSize::Regular)
                .tone(ButtonTone::Primary)
                .on_press(|s: &mut StudioApp, tx: &mut Tx| s.toggle_play(tx))
                .build(p),
        )
        .child(
            Button::new("+")
                .size(ButtonSize::Regular)
                .tone(ButtonTone::Neutral)
                .on_press(|s: &mut StudioApp| s.nudge_bpm(1))
                .build(p),
        )
        .child(
            Button::new("+5")
                .size(ButtonSize::Small)
                .tone(ButtonTone::Ghost)
                .on_press(|s: &mut StudioApp| s.nudge_bpm(5))
                .build(p),
        )
        .child(
            Button::new("Tap")
                .size(ButtonSize::Regular)
                .tone(ButtonTone::Neutral)
                .on_press(|s: &mut StudioApp| s.tap_tempo())
                .build(p),
        );

    let mut content = col()
        .key("practice-view")
        .grow(1.0)
        .w_full()
        .center()
        .gap(18.0)
        .child(beat_dots(s, p))
        .child(
            col()
                .key("bpm-block")
                .center()
                .gap(4.0)
                .child(
                    text(format!("{}", s.bpm))
                        .key("bpm-hero")
                        .font(bpm_style)
                        .color(if s.is_gap_bar {
                            p.muted()
                        } else {
                            p.text()
                        }),
                )
                .child(
                    text(meta_line)
                        .key("bpm-meta")
                        .font(p.meta())
                        .color(if s.is_gap_bar {
                            Color::srgb(0xf5_9e_0b)
                        } else {
                            p.muted()
                        }),
                ),
        )
        .child(transport)
        .child(tempo_presets_row(s, p))
        .child(control_strip(s, p))
        .child(pomodoro_pill(s, p));

    if s.midi_connected || s.rhythm.summary().notes_evaluated > 0 || !s.replay.is_empty() {
        content = content.child(rhythm_band(s, p));
    }

    if let Some(notice) = &s.session_saved_notice {
        content = content.child(
            text(notice.clone())
                .key("session-notice")
                .font(p.meta())
                .color(p.muted()),
        );
    }

    if let Some(notice) = &s.status_notice {
        content = content.child(
            text(notice.clone())
                .key("status-notice")
                .font(p.meta())
                .color(p.muted()),
        );
    }

    content
}
