use anomaly_rune_ui::surface::{self, SurfaceLevel};
use anomaly_rune_ui::{Button, ButtonSize, ButtonTone, Paint, StatusPill, Tone};
use rune::{Color, El, ScrollSpec, col, el, row, text};

use crate::roland_tones::{ALL_TONES, TONE_CATEGORY_LABELS, tones_in_category};
use crate::state::StudioApp;

pub fn view(s: &StudioApp, p: Paint) -> El {
    let dark = p.dark();
    let rule_color = if dark { p.k.light(0.08) } else { p.k.dark_a(0.08) };
    let active_cat = s.tone_category_idx.min(TONE_CATEGORY_LABELS.len() - 1);

    let active_name = ALL_TONES
        .get(s.active_tone_idx)
        .map(|t| t.name)
        .unwrap_or("Concert Piano");

    let header = row()
        .key("tb-head")
        .w_full()
        .center_y()
        .justify_between()
        .child(
            row()
                .key("tb-title-row")
                .gap(10.0)
                .center_y()
                .child(
                    text("Sonidos Roland FP-30X")
                        .key("tb-title")
                        .font(p.title())
                        .color(p.text()),
                )
                .child(
                    StatusPill::new(format!("{} tonos", ALL_TONES.len()))
                        .tone(Tone::Neutral)
                        .compact(true)
                        .tabular(true)
                        .build(p),
                ),
        )
        .child(
            row()
                .key("tb-head-right")
                .gap(8.0)
                .center_y()
                .child(
                    text(active_name)
                        .key("tb-active-name")
                        .font(p.meta())
                        .color(p.accent()),
                )
                .child(
                    Button::new("Cerrar")
                        .size(ButtonSize::Small)
                        .tone(ButtonTone::Primary)
                        .on_press(|s: &mut StudioApp| s.tone_browser_open = false)
                        .build(p),
                ),
        );

    // 9 category pills
    let mut cats = row().key("tb-cats").w_full().gap(4.0).flex_wrap();
    for (ci, label) in TONE_CATEGORY_LABELS.iter().enumerate() {
        let count = tones_in_category(ci).count();
        let active = ci == active_cat;
        cats = cats.child(
            Button::new(format!("{label} ({count})"))
                .size(ButtonSize::Small)
                .tone(if active {
                    ButtonTone::Neutral
                } else {
                    ButtonTone::GhostMuted
                })
                .on_press(move |s: &mut StudioApp| s.tone_category_idx = ci)
                .build(p),
        );
    }

    // Tone chips wrapped cleanly inside the modal
    let mut grid = row()
        .key("tb-grid")
        .w_full()
        .gap(6.0)
        .flex_wrap();

    for (global_idx, tone) in tones_in_category(active_cat) {
        let active = s.active_tone_idx == global_idx;
        grid = grid.child(
            Button::new(tone.name)
                .size(ButtonSize::Small)
                .tone(if active {
                    ButtonTone::Primary
                } else {
                    ButtonTone::Neutral
                })
                .on_press(move |s: &mut StudioApp| s.select_roland_tone(global_idx))
                .build(p),
        );
    }

    let body_card = col()
        .key("tb-card-body")
        .w(740.0)
        .max_h(540.0)
        .padding(20.0)
        .gap(14.0)
        .child(header)
        .child(
            el().key("tb-sep")
                .w_full()
                .h(p.hair.max(0.5))
                .fill(rule_color)
                .a11y_hidden(),
        )
        .child(cats)
        .child(
            col()
                .key("tb-grid-wrap")
                .w_full()
                .max_h(360.0)
                .scroll(ScrollSpec { stick_bottom: false })
                .child(grid),
        );

    let modal = surface::apply(body_card, p, SurfaceLevel::Overlay, p.m.radii.lg);

    el()
        .key("tone-browser-scrim")
        .w_full()
        .h_full()
        .fill(Color::srgba(0x00_00_00_88))
        .center()
        .absolute(0.0, 0.0)
        .child(modal)
}
