use anomaly_rune_ui::surface::{self, SurfaceLevel};
use anomaly_rune_ui::{Button, ButtonSize, ButtonTone, Paint, Segmented, StatusPill, Tone};
use rune::{El, ScrollSpec, Tx, col, el, row, text};

use crate::midi_transport::MidiTransportKind;
use crate::piano::note_name;
use crate::roland::{
    BRILLIANCE_LABELS, KEY_TOUCH_LABELS, PIANO_METRONOME_TONE_LABELS, QUICK_TONES,
};
use crate::state::{KeyboardMode, StudioApp};

fn section_header(key: &str, title: &str, p: Paint) -> El {
    text(title.to_owned())
        .key(key.to_owned())
        .font(p.tag())
        .color(p.faint())
}

pub fn view(s: &StudioApp, p: Paint) -> El {
    let dark = p.dark();
    let rule_color = if dark { p.k.light(0.08) } else { p.k.dark_a(0.08) };

    let transport_tone = match s.transport_kind {
        MidiTransportKind::Usb => Tone::Success,
        MidiTransportKind::Ble5ms => Tone::Warning,
        MidiTransportKind::Unknown => Tone::Muted,
    };

    let header = row()
        .key("midi-drawer-head")
        .w_full()
        .center_y()
        .justify_between()
        .child(
            row()
                .key("midi-drawer-title-row")
                .gap(6.0)
                .center_y()
                .child(
                    text("FP-30X")
                        .key("midi-drawer-title")
                        .font(p.strong())
                        .color(p.text()),
                )
                .child(
                    el().key("midi-tr-pill").child(
                        StatusPill::new(s.transport_kind.label())
                            .tone(transport_tone)
                            .dot(s.midi_connected)
                            .compact(true)
                            .build(p),
                    ),
                )
                .child(
                    el().key("midi-sync-pill").child(
                        StatusPill::new(if s.roland_synced { "Sync" } else { "Sin sync" })
                            .tone(if s.roland_synced {
                                Tone::Success
                            } else {
                                Tone::Muted
                            })
                            .compact(true)
                            .build(p),
                    ),
                ),
        )
        .child(
            Button::new("Cerrar")
                .size(ButtonSize::Small)
                .tone(ButtonTone::GhostMuted)
                .on_press(|s: &mut StudioApp| s.midi_drawer_open = false)
                .build(p),
        );

    let connection_actions = row()
        .key("midi-conn-actions")
        .gap(6.0)
        .center_y()
        .child(
            Button::new(if s.midi_connected {
                "Desconectar"
            } else {
                "Conectar"
            })
            .size(ButtonSize::Small)
            .tone(if s.midi_connected {
                ButtonTone::Neutral
            } else {
                ButtonTone::Primary
            })
            .on_press(|s: &mut StudioApp, tx: &mut Tx| s.toggle_midi_connection(tx))
            .build(p),
        )
        .child(
            Button::new("Sync")
                .size(ButtonSize::Small)
                .tone(ButtonTone::Ghost)
                .on_press(|s: &mut StudioApp| s.send_roland_handshake())
                .build(p),
        )
        .child(
            Button::new("C4")
                .size(ButtonSize::Small)
                .tone(ButtonTone::Ghost)
                .on_press(|s: &mut StudioApp| s.send_test_note_ping())
                .build(p),
        );

    // Ports card (compact)
    let mut inputs_col = col().key("midi-inputs").gap(3.0);
    if s.midi_inputs.is_empty() {
        inputs_col = inputs_col.child(
            text("Sin entradas")
                .key("midi-no-inputs")
                .font(p.meta())
                .color(p.faint()),
        );
    } else {
        for port in &s.midi_inputs {
            let id = port.id.clone();
            let active = s.selected_input.as_deref() == Some(id.as_str());
            inputs_col = inputs_col.child(
                Button::new(port.name.clone())
                    .size(ButtonSize::Small)
                    .tone(if active {
                        ButtonTone::Neutral
                    } else {
                        ButtonTone::Ghost
                    })
                    .on_press(move |s: &mut StudioApp, tx: &mut Tx| {
                        s.select_midi_input(Some(id.clone()), tx);
                    })
                    .build(p),
            );
        }
    }

    let ports_card = surface::apply(
        col()
            .key("midi-ports-card")
            .w_full()
            .padding(10.0)
            .gap(6.0)
            .child(
                row()
                    .key("midi-ports-hdr-row")
                    .w_full()
                    .center_y()
                    .justify_between()
                    .child(section_header("midi-in-hdr", "PUERTO MIDI", p))
                    .child(
                        Button::new("↻")
                            .size(ButtonSize::Small)
                            .tone(ButtonTone::GhostMuted)
                            .on_press(|s: &mut StudioApp| s.refresh_midi_ports())
                            .build(p),
                    ),
            )
            .child(inputs_col),
        p,
        SurfaceLevel::Card,
        p.m.radii.md,
    );

    // Quick tones card
    let mut tones_grid = row().key("roland-tones-grid").gap(4.0).flex_wrap();
    for (idx, tone) in QUICK_TONES.iter().enumerate() {
        let active = s.active_tone_idx == idx;
        tones_grid = tones_grid.child(
            Button::new(tone.label)
                .size(ButtonSize::Small)
                .tone(if active {
                    ButtonTone::Neutral
                } else {
                    ButtonTone::GhostMuted
                })
                .on_press(move |s: &mut StudioApp| s.select_quick_tone(idx))
                .build(p),
        );
    }

    let tones_card = surface::apply(
        col()
            .key("roland-tones-card")
            .w_full()
            .padding(10.0)
            .gap(6.0)
            .child(
                row()
                    .key("roland-tones-hdr-row")
                    .w_full()
                    .center_y()
                    .justify_between()
                    .child(section_header("roland-tones-hdr", "SONIDOS FP-30X", p))
                    .child(
                        Button::new(format!("Todos ({})", crate::roland_tones::ALL_TONES.len()))
                            .size(ButtonSize::Small)
                            .tone(ButtonTone::Ghost)
                            .on_press(|s: &mut StudioApp| s.tone_browser_open = true)
                            .build(p),
                    ),
            )
            .child(tones_grid),
        p,
        SurfaceLevel::Card,
        p.m.radii.md,
    );

    // Mode & split card
    let mode_switch = Segmented::new(
        "roland-mode",
        &KeyboardMode::LABELS,
        Some(s.keyboard_mode.index()),
    )
    .label("Modo de teclado")
    .fit()
    .on_pick(|s: &mut StudioApp, idx, _| {
        if let Some(mode) = KeyboardMode::from_index(idx) {
            s.set_keyboard_mode(mode);
        }
    })
    .build(p);

    let split_row = row()
        .key("split-point-row")
        .w_full()
        .center_y()
        .justify_between()
        .child(
            text(format!("Split: {}", note_name(s.split_point_midi)))
                .key("split-point-val")
                .font(p.tabular(p.meta()))
                .color(p.text()),
        )
        .child(
            row()
                .key("split-point-btns")
                .gap(4.0)
                .child(
                    Button::new("−")
                        .size(ButtonSize::Small)
                        .tone(ButtonTone::Neutral)
                        .on_press(|s: &mut StudioApp| s.nudge_split_point(-1))
                        .build(p),
                )
                .child(
                    Button::new("+")
                        .size(ButtonSize::Small)
                        .tone(ButtonTone::Neutral)
                        .on_press(|s: &mut StudioApp| s.nudge_split_point(1))
                        .build(p),
                ),
        );

    let mode_card = surface::apply(
        col()
            .key("roland-card")
            .w_full()
            .padding(10.0)
            .gap(8.0)
            .child(section_header("roland-mode-hdr", "MODO Y SPLIT", p))
            .child(mode_switch)
            .child(split_row),
        p,
        SurfaceLevel::Card,
        p.m.radii.md,
    );

    // Piano parameters card (SysEx DT1)
    let brilliance_idx = (s.roland_brilliance + 1).clamp(0, 2) as usize;
    let brilliance_switch = Segmented::new("roland-brilliance", &BRILLIANCE_LABELS, Some(brilliance_idx))
        .label("Brillo")
        .fit()
        .on_pick(|s: &mut StudioApp, idx, _| {
            s.set_roland_brilliance(idx as i8 - 1);
        })
        .build(p);

    let piano_card = surface::apply(
        col()
            .key("roland-params-card")
            .w_full()
            .padding(10.0)
            .gap(6.0)
            .child(section_header("roland-params-hdr", "AJUSTES DEL PIANO", p))
            .child(
                row()
                    .key("r-vol-row")
                    .w_full()
                    .center_y()
                    .justify_between()
                    .child(
                        text(format!("Vol: {}", s.roland_master_volume))
                            .key("r-vol-val")
                            .font(p.tabular(p.meta()))
                            .color(p.text()),
                    )
                    .child(
                        row()
                            .key("r-vol-btns")
                            .gap(3.0)
                            .child(
                                Button::new("−10")
                                    .size(ButtonSize::Small)
                                    .tone(ButtonTone::Ghost)
                                    .on_press(|s: &mut StudioApp| s.nudge_roland_master_volume(-10))
                                    .build(p),
                            )
                            .child(
                                Button::new("+10")
                                    .size(ButtonSize::Small)
                                    .tone(ButtonTone::Ghost)
                                    .on_press(|s: &mut StudioApp| s.nudge_roland_master_volume(10))
                                    .build(p),
                            ),
                    ),
            )
            .child(
                row()
                    .key("r-amb-row")
                    .w_full()
                    .center_y()
                    .justify_between()
                    .child(
                        text(format!("Ambiente: {}", s.roland_ambience))
                            .key("r-amb-val")
                            .font(p.tabular(p.meta()))
                            .color(p.text()),
                    )
                    .child(
                        row()
                            .key("r-amb-btns")
                            .gap(3.0)
                            .child(
                                Button::new("−")
                                    .size(ButtonSize::Small)
                                    .tone(ButtonTone::Neutral)
                                    .on_press(|s: &mut StudioApp| s.nudge_roland_ambience(-1))
                                    .build(p),
                            )
                            .child(
                                Button::new("+")
                                    .size(ButtonSize::Small)
                                    .tone(ButtonTone::Neutral)
                                    .on_press(|s: &mut StudioApp| s.nudge_roland_ambience(1))
                                    .build(p),
                            ),
                    ),
            )
            .child(
                row()
                    .key("r-touch-row")
                    .w_full()
                    .center_y()
                    .justify_between()
                    .child(
                        text(format!(
                            "Tacto: {}",
                            KEY_TOUCH_LABELS[s.roland_key_touch as usize]
                        ))
                        .key("r-touch-val")
                        .font(p.meta())
                        .color(p.text()),
                    )
                    .child(
                        row()
                            .key("r-touch-btns")
                            .gap(3.0)
                            .child(
                                Button::new("−")
                                    .size(ButtonSize::Small)
                                    .tone(ButtonTone::Neutral)
                                    .on_press(|s: &mut StudioApp| {
                                        s.set_roland_key_touch(s.roland_key_touch.saturating_sub(1))
                                    })
                                    .build(p),
                            )
                            .child(
                                Button::new("+")
                                    .size(ButtonSize::Small)
                                    .tone(ButtonTone::Neutral)
                                    .on_press(|s: &mut StudioApp| {
                                        s.set_roland_key_touch((s.roland_key_touch + 1).min(5))
                                    })
                                    .build(p),
                            ),
                    ),
            )
            .child(
                row()
                    .key("r-bril-row")
                    .w_full()
                    .center_y()
                    .justify_between()
                    .child(
                        text("Brillo")
                            .key("r-bril-lbl")
                            .font(p.meta())
                            .color(p.text()),
                    )
                    .child(brilliance_switch),
            ),
        p,
        SurfaceLevel::Card,
        p.m.radii.md,
    );

    // FP-30X built-in metronome card
    let p_tone_switch = Segmented::new(
        "fp-metro-tone",
        &PIANO_METRONOME_TONE_LABELS,
        Some(s.roland_metronome_tone as usize),
    )
    .label("Tono metrónomo")
    .fit()
    .on_pick(|s: &mut StudioApp, idx, _| {
        s.set_roland_metronome_tone(idx as u8);
    })
    .build(p);

    let fp_metro_card = surface::apply(
        col()
            .key("fp-metro-card")
            .w_full()
            .padding(10.0)
            .gap(6.0)
            .child(section_header("fp-metro-hdr", "METRÓNOMO DEL PIANO", p))
            .child(p_tone_switch)
            .child(
                row()
                    .key("fp-metro-vol-row")
                    .w_full()
                    .center_y()
                    .justify_between()
                    .child(
                        text(format!("Vol: {}", s.roland_metronome_volume))
                            .key("fp-metro-vol-val")
                            .font(p.tabular(p.meta()))
                            .color(p.text()),
                    )
                    .child(
                        row()
                            .key("fp-metro-vol-btns")
                            .gap(3.0)
                            .child(
                                Button::new("−")
                                    .size(ButtonSize::Small)
                                    .tone(ButtonTone::Neutral)
                                    .on_press(|s: &mut StudioApp| s.nudge_roland_metronome_volume(-1))
                                    .build(p),
                            )
                            .child(
                                Button::new("+")
                                    .size(ButtonSize::Small)
                                    .tone(ButtonTone::Neutral)
                                    .on_press(|s: &mut StudioApp| s.nudge_roland_metronome_volume(1))
                                    .build(p),
                            ),
                    ),
            ),
        p,
        SurfaceLevel::Card,
        p.m.radii.md,
    );

    let mut presets_list = col().key("rp-list").w_full().gap(3.0);
    if s.sound_presets.is_empty() {
        presets_list = presets_list.child(
            text("Sin presets en DB")
                .key("rp-empty")
                .font(p.meta())
                .color(p.faint()),
        );
    } else {
        for (idx, preset) in s.sound_presets.iter().take(4).enumerate() {
            let load_id = preset.id.clone();
            let del_id = preset.id.clone();
            let is_active = s.active_sound_preset_id.as_deref() == Some(preset.id.as_str());
            presets_list = presets_list.child(
                row()
                    .key(format!("rp-row-{idx}"))
                    .w_full()
                    .center_y()
                    .justify_between()
                    .gap(4.0)
                    .child(
                        Button::new(preset.name.clone())
                            .size(ButtonSize::Small)
                            .tone(if is_active {
                                ButtonTone::Neutral
                            } else {
                                ButtonTone::Ghost
                            })
                            .on_press(move |s: &mut StudioApp| s.apply_sound_preset(&load_id))
                            .build(p),
                    )
                    .child(
                        Button::new("×")
                            .size(ButtonSize::Small)
                            .tone(ButtonTone::GhostMuted)
                            .on_press(move |s: &mut StudioApp| s.delete_sound_preset(&del_id))
                            .build(p),
                    ),
            );
        }
    }

    let presets_card = surface::apply(
        col()
            .key("roland-presets-card")
            .w_full()
            .padding(10.0)
            .gap(6.0)
            .child(
                row()
                    .key("rp-hdr-row")
                    .w_full()
                    .center_y()
                    .justify_between()
                    .child(section_header("rp-hdr", "PRESETS (DB)", p))
                    .child(
                        row()
                            .key("rp-hdr-btns")
                            .gap(2.0)
                            .child(
                                Button::new("+")
                                    .size(ButtonSize::Small)
                                    .tone(ButtonTone::Neutral)
                                    .on_press(|s: &mut StudioApp| s.save_new_sound_preset())
                                    .build(p),
                            )
                            .child(
                                Button::new("Act.")
                                    .size(ButtonSize::Small)
                                    .tone(ButtonTone::Ghost)
                                    .on_press(|s: &mut StudioApp| s.update_active_sound_preset())
                                    .build(p),
                            ),
                    ),
            )
            .child(presets_list),
        p,
        SurfaceLevel::Card,
        p.m.radii.md,
    );

    let mut inner = col()
        .key("midi-drawer-body")
        .w(292.0)
        .h_full()
        .padding(12.0)
        .gap(8.0)
        .scroll(ScrollSpec { stick_bottom: false })
        .fill(SurfaceLevel::Panel.fill(p))
        .child(header)
        .child(connection_actions)
        .child(ports_card)
        .child(tones_card)
        .child(presets_card)
        .child(mode_card)
        .child(piano_card)
        .child(fp_metro_card);

    if let Some(msg) = &s.midi_notice {
        inner = inner.child(
            text(msg.clone())
                .key("midi-notice")
                .font(p.meta())
                .color(p.muted()),
        );
    }

    row()
        .key("midi-drawer")
        .h_full()
        .child(
            el().key("midi-drawer-rule")
                .w(p.hair.max(0.5))
                .h_full()
                .fill(rule_color)
                .a11y_hidden(),
        )
        .child(inner)
}
