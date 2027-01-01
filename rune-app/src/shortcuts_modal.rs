use anomaly_rune_ui::keycaps::{KeySize, keycaps};
use anomaly_rune_ui::surface::{self, SurfaceLevel};
use anomaly_rune_ui::{Button, ButtonSize, ButtonTone, Paint};
use rune::{Color, El, col, el, row, text};

use crate::state::StudioApp;

const SHORTCUTS: [(&str, &[&str]); 11] = [
    ("Iniciar / detener metrónomo", &["Space"]),
    ("Ajustar BPM (±1)", &["↑", "↓"]),
    ("Ajustar BPM (±5)", &["⇧", "↑", "↓"]),
    ("Tap Tempo", &["T"]),
    ("Silenciar / activar audio", &["M"]),
    ("Command Palette", &["⌘", "K"]),
    ("Cambiar vista", &["⌘", "1–4"]),
    ("Mostrar / ocultar Piano Dock", &["⌘", "P"]),
    ("Mostrar / ocultar Panel MIDI", &["⌘", "M"]),
    ("Ajustes", &["⌘", ","]),
    ("Alternar Claro / Oscuro", &["⌘", "D"]),
];

pub fn view(p: Paint) -> El {
    let dark = p.dark();
    let rule_color = if dark { p.k.light(0.08) } else { p.k.dark_a(0.08) };

    let header = row()
        .key("sc-head")
        .w_full()
        .center_y()
        .justify_between()
        .child(
            text("Atajos de teclado")
                .key("sc-title")
                .font(p.title())
                .color(p.text()),
        )
        .child(
            Button::new("Cerrar")
                .size(ButtonSize::Small)
                .tone(ButtonTone::Primary)
                .on_press(|s: &mut StudioApp| s.shortcuts_open = false)
                .build(p),
        );

    let mut rows = col().key("sc-rows").w_full().gap(0.0);
    for (idx, &(label, keys)) in SHORTCUTS.iter().enumerate() {
        if idx > 0 {
            rows = rows.child(
                el().key(format!("sc-sep-{idx}"))
                    .w_full()
                    .h(p.hair.max(0.5))
                    .fill(rule_color)
                    .a11y_hidden(),
            );
        }
        let legends: Vec<String> = keys.iter().map(|s| (*s).to_string()).collect();
        rows = rows.child(
            row()
                .key(format!("sc-row-{idx}"))
                .w_full()
                .py(8.0)
                .center_y()
                .justify_between()
                .child(
                    text(label.to_owned())
                        .key(format!("sc-lbl-{idx}"))
                        .font(p.row_title())
                        .color(p.text()),
                )
                .child(keycaps(p, format!("sc-cap-{idx}"), KeySize::Small, &legends)),
        );
    }

    let body = col()
        .key("sc-body")
        .w(460.0)
        .padding(20.0)
        .gap(12.0)
        .child(header)
        .child(
            el().key("sc-head-sep")
                .w_full()
                .h(p.hair.max(0.5))
                .fill(rule_color)
                .a11y_hidden(),
        )
        .child(rows);

    let modal = surface::apply(body, p, SurfaceLevel::Overlay, p.m.radii.lg);

    el()
        .key("shortcuts-scrim")
        .w_full()
        .h_full()
        .fill(Color::srgba(0x00_00_00_88))
        .center()
        .absolute(0.0, 0.0)
        .child(modal)
}
