use anomaly_rune_ui::surface::{self, SurfaceLevel};
use anomaly_rune_ui::{Button, ButtonSize, ButtonTone, Paint, Segmented, StatusPill, Tone};
use rune::{El, Tx, col, el, row, text};

use crate::midi_transport::MidiTransportKind;
use crate::piano::note_name;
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
                .gap(8.0)
                .center_y()
                .child(
                    text("Roland FP-30X")
                        .key("midi-drawer-title")
                        .font(p.strong())
                        .color(p.text()),
                )
                .child(
                    StatusPill::new(s.transport_kind.label())
                        .tone(transport_tone)
                        .dot(s.midi_connected)
                        .compact(true)
                        .build(p),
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
        .gap(8.0)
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
            Button::new("Actualizar")
                .size(ButtonSize::Small)
                .tone(ButtonTone::Ghost)
                .on_press(|s: &mut StudioApp| s.refresh_midi_ports())
                .build(p),
        );

    let mut inputs_col = col().key("midi-inputs").gap(4.0);
    if s.midi_inputs.is_empty() {
        inputs_col = inputs_col.child(
            text("Sin entradas detectadas")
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

    let mut outputs_col = col().key("midi-outputs").gap(4.0);
    if s.midi_outputs.is_empty() {
        outputs_col = outputs_col.child(
            text("Sin salidas detectadas")
                .key("midi-no-outputs")
                .font(p.meta())
                .color(p.faint()),
        );
    } else {
        for port in &s.midi_outputs {
            let id = port.id.clone();
            let active = s.selected_output.as_deref() == Some(id.as_str());
            outputs_col = outputs_col.child(
                Button::new(port.name.clone())
                    .size(ButtonSize::Small)
                    .tone(if active {
                        ButtonTone::Neutral
                    } else {
                        ButtonTone::Ghost
                    })
                    .on_press(move |s: &mut StudioApp| {
                        s.select_midi_output(Some(id.clone()));
                    })
                    .build(p),
            );
        }
    }

    let ports_card = surface::apply(
        col()
            .key("midi-ports-card")
            .w_full()
            .padding(12.0)
            .gap(10.0)
            .child(section_header("midi-in-hdr", "ENTRADA", p))
            .child(inputs_col)
            .child(
                el().key("midi-ports-sep")
                    .w_full()
                    .h(p.hair.max(0.5))
                    .fill(rule_color)
                    .a11y_hidden(),
            )
            .child(section_header("midi-out-hdr", "SALIDA", p))
            .child(outputs_col),
        p,
        SurfaceLevel::Card,
        p.m.radii.md,
    );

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

    let roland_actions = row()
        .key("roland-actions")
        .gap(8.0)
        .child(
            Button::new("Sync SysEx")
                .size(ButtonSize::Small)
                .tone(ButtonTone::Neutral)
                .on_press(|s: &mut StudioApp| s.send_roland_handshake())
                .build(p),
        )
        .child(
            Button::new("Ping C4")
                .size(ButtonSize::Small)
                .tone(ButtonTone::Ghost)
                .on_press(|s: &mut StudioApp| s.send_test_note_ping())
                .build(p),
        );

    let roland_card = surface::apply(
        col()
            .key("roland-card")
            .w_full()
            .padding(12.0)
            .gap(10.0)
            .child(section_header("roland-mode-hdr", "MODO DE TECLADO", p))
            .child(mode_switch)
            .child(split_row)
            .child(roland_actions),
        p,
        SurfaceLevel::Card,
        p.m.radii.md,
    );

    let cal_card = surface::apply(
        col()
            .key("cal-card")
            .w_full()
            .padding(12.0)
            .gap(8.0)
            .child(section_header("cal-hdr", "CALIBRACIÓN", p))
            .child(
                row()
                    .key("cal-row")
                    .w_full()
                    .center_y()
                    .justify_between()
                    .child(
                        text(format!("Offset: {:+.0} ms", s.rhythm.calibration_offset_ms))
                            .key("cal-val")
                            .font(p.tabular(p.meta()))
                            .color(p.text()),
                    )
                    .child(
                        row()
                            .key("cal-btns")
                            .gap(4.0)
                            .child(
                                Button::new("−5")
                                    .size(ButtonSize::Small)
                                    .tone(ButtonTone::Ghost)
                                    .on_press(|s: &mut StudioApp| s.nudge_calibration(-5.0))
                                    .build(p),
                            )
                            .child(
                                Button::new("−1")
                                    .size(ButtonSize::Small)
                                    .tone(ButtonTone::Neutral)
                                    .on_press(|s: &mut StudioApp| s.nudge_calibration(-1.0))
                                    .build(p),
                            )
                            .child(
                                Button::new("+1")
                                    .size(ButtonSize::Small)
                                    .tone(ButtonTone::Neutral)
                                    .on_press(|s: &mut StudioApp| s.nudge_calibration(1.0))
                                    .build(p),
                            )
                            .child(
                                Button::new("+5")
                                    .size(ButtonSize::Small)
                                    .tone(ButtonTone::Ghost)
                                    .on_press(|s: &mut StudioApp| s.nudge_calibration(5.0))
                                    .build(p),
                            ),
                    ),
            ),
        p,
        SurfaceLevel::Card,
        p.m.radii.md,
    );

    let mut inner = col()
        .key("midi-drawer-body")
        .w(292.0)
        .h_full()
        .padding(14.0)
        .gap(12.0)
        .fill(SurfaceLevel::Panel.fill(p))
        .child(header)
        .child(connection_actions)
        .child(ports_card)
        .child(roland_card)
        .child(cal_card);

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
