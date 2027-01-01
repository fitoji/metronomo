use anomaly_rune_ui::surface::{self, SurfaceLevel};
use anomaly_rune_ui::{Button, ButtonSize, ButtonTone, Paint, Segmented};
use rune::{Color, El, col, el, row, text};

use crate::state::{MetronomeSound, StudioApp};

fn section_label(key: &str, label: &str, p: Paint) -> El {
    text(label.to_owned())
        .key(key.to_owned())
        .font(p.tag())
        .color(p.faint())
}

pub fn view(s: &StudioApp, p: Paint) -> El {
    let dark = p.dark();
    let rule_color = if dark { p.k.light(0.08) } else { p.k.dark_a(0.08) };
    let appearance_idx = match s.dark {
        Some(false) => 0,
        Some(true) => 1,
        None => 2,
    };

    let appearance_switch = Segmented::new(
        "settings-appearance",
        &["Claro", "Oscuro", "Sistema"],
        Some(appearance_idx),
    )
    .label("Apariencia")
    .fit()
    .on_pick(|s: &mut StudioApp, idx, _| {
        s.dark = match idx {
            0 => Some(false),
            1 => Some(true),
            _ => None,
        };
        s.save_settings_file();
    })
    .build(p);

    let sound_switch = Segmented::new(
        "settings-sound",
        &MetronomeSound::LABELS,
        Some(s.sound.index()),
    )
    .label("Sonido")
    .fit()
    .on_pick(|s: &mut StudioApp, idx, _| {
        if let Some(snd) = MetronomeSound::from_index(idx) {
            s.set_sound(snd);
            s.save_settings_file();
        }
    })
    .build(p);

    let vol_pct = (s.volume * 100.0).round() as i32;
    let vol_row = row()
        .key("set-vol-row")
        .w_full()
        .center_y()
        .justify_between()
        .child(
            text(format!("Volumen: {vol_pct}%"))
                .key("set-vol-val")
                .font(p.tabular(p.row_title()))
                .color(p.text()),
        )
        .child(
            row()
                .key("set-vol-btns")
                .gap(4.0)
                .child(
                    Button::new("−10%")
                        .size(ButtonSize::Small)
                        .tone(ButtonTone::Neutral)
                        .on_press(|s: &mut StudioApp| s.nudge_volume(-0.10))
                        .build(p),
                )
                .child(
                    Button::new("+10%")
                        .size(ButtonSize::Small)
                        .tone(ButtonTone::Neutral)
                        .on_press(|s: &mut StudioApp| s.nudge_volume(0.10))
                        .build(p),
                ),
        );

    let cal_row = row()
        .key("set-cal-row")
        .w_full()
        .center_y()
        .justify_between()
        .child(
            text(format!("Calibración MIDI: {:+.0} ms", s.rhythm.calibration_offset_ms))
                .key("set-cal-val")
                .font(p.tabular(p.row_title()))
                .color(p.text()),
        )
        .child(
            row()
                .key("set-cal-btns")
                .gap(4.0)
                .child(
                    Button::new("−5")
                        .size(ButtonSize::Small)
                        .tone(ButtonTone::Ghost)
                        .on_press(|s: &mut StudioApp| {
                            s.nudge_calibration(-5.0);
                            s.save_settings_file();
                        })
                        .build(p),
                )
                .child(
                    Button::new("−1")
                        .size(ButtonSize::Small)
                        .tone(ButtonTone::Neutral)
                        .on_press(|s: &mut StudioApp| {
                            s.nudge_calibration(-1.0);
                            s.save_settings_file();
                        })
                        .build(p),
                )
                .child(
                    Button::new("+1")
                        .size(ButtonSize::Small)
                        .tone(ButtonTone::Neutral)
                        .on_press(|s: &mut StudioApp| {
                            s.nudge_calibration(1.0);
                            s.save_settings_file();
                        })
                        .build(p),
                )
                .child(
                    Button::new("+5")
                        .size(ButtonSize::Small)
                        .tone(ButtonTone::Ghost)
                        .on_press(|s: &mut StudioApp| {
                            s.nudge_calibration(5.0);
                            s.save_settings_file();
                        })
                        .build(p),
                ),
        );

    let auto_midi_row = row()
        .key("set-auto-midi-row")
        .w_full()
        .center_y()
        .justify_between()
        .child(
            text("Auto-conectar MIDI al abrir")
                .key("set-auto-midi-lbl")
                .font(p.row_title())
                .color(p.text()),
        )
        .child(
            Button::new(if s.auto_connect_midi { "Activado" } else { "Desactivado" })
                .size(ButtonSize::Small)
                .tone(if s.auto_connect_midi {
                    ButtonTone::Primary
                } else {
                    ButtonTone::Neutral
                })
                .on_press(|s: &mut StudioApp| s.toggle_auto_connect_midi())
                .build(p),
        );

    let data_dir_str = s
        .active_db_path
        .as_ref()
        .or(s.data_dir.as_ref())
        .map(|d| d.to_string_lossy().into_owned())
        .unwrap_or_else(|| "~/Documents/MetronomoFito/metronomo-practice.db".to_string());

    let header = row()
        .key("set-head")
        .w_full()
        .center_y()
        .justify_between()
        .child(
            text("Ajustes")
                .key("set-title")
                .font(p.title())
                .color(p.text()),
        )
        .child(
            Button::new("Listo")
                .size(ButtonSize::Small)
                .tone(ButtonTone::Primary)
                .on_press(|s: &mut StudioApp| s.settings_open = false)
                .build(p),
        );

    let mut card_body = col()
        .key("set-body")
        .w(520.0)
        .padding(20.0)
        .gap(16.0)
        .child(header)
        .child(
            el().key("set-sep-1")
                .w_full()
                .h(p.hair.max(0.5))
                .fill(rule_color)
                .a11y_hidden(),
        )
        .child(
            col()
                .key("set-appearance-sec")
                .gap(8.0)
                .child(section_label("set-app-lbl", "APARIENCIA", p))
                .child(appearance_switch),
        )
        .child(
            col()
                .key("set-audio-sec")
                .gap(8.0)
                .child(section_label("set-aud-lbl", "AUDIO", p))
                .child(sound_switch)
                .child(vol_row)
                .child(cal_row)
                .child(auto_midi_row),
        )
        .child(
            col()
                .key("set-data-sec")
                .gap(8.0)
                .child(section_label("set-data-lbl", "DATOS Y BACKUP", p))
                .child(
                    text(data_dir_str)
                        .key("set-data-path")
                        .font(p.mono())
                        .color(p.muted()),
                )
                .child(
                    row()
                        .key("set-data-btns")
                        .gap(8.0)
                        .child(
                            Button::new("Abrir en Finder")
                                .size(ButtonSize::Small)
                                .tone(ButtonTone::Neutral)
                                .on_press(|s: &mut StudioApp| s.open_data_folder())
                                .build(p),
                        )
                        .child(
                            Button::new("Abrir .db…")
                                .size(ButtonSize::Small)
                                .tone(ButtonTone::Ghost)
                                .on_press(|s: &mut StudioApp| s.open_custom_db())
                                .build(p),
                        )
                        .child(
                            Button::new("Exportar JSON")
                                .size(ButtonSize::Small)
                                .tone(ButtonTone::Ghost)
                                .on_press(|s: &mut StudioApp| s.export_backup_json())
                                .build(p),
                        )
                        .child(
                            Button::new("Importar JSON")
                                .size(ButtonSize::Small)
                                .tone(ButtonTone::Ghost)
                                .on_press(|s: &mut StudioApp| s.import_backup_json())
                                .build(p),
                        ),
                ),
        );

    if let Some(msg) = &s.settings_notice {
        card_body = card_body.child(
            text(msg.clone())
                .key("set-notice")
                .font(p.meta())
                .color(p.muted()),
        );
    }

    let modal_card = surface::apply(card_body, p, SurfaceLevel::Overlay, p.m.radii.lg);

    el()
        .key("settings-scrim")
        .w_full()
        .h_full()
        .fill(Color::srgba(0x00_00_00_88))
        .center()
        .absolute(0.0, 0.0)
        .child(modal_card)
}
