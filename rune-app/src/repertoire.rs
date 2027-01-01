use anomaly_rune_ui::surface::{self, SurfaceLevel};
use anomaly_rune_ui::{Button, ButtonSize, ButtonTone, Paint, StatusPill, Tone};
use rune::{Color, El, col, el, row, text};

use crate::state::{DAILY_GOAL_OPTIONS, StudioApp};

pub fn view(s: &StudioApp, p: Paint) -> El {
    let dark = p.dark();
    let rule_color = if dark { p.k.light(0.08) } else { p.k.dark_a(0.08) };
    let today_mins = (s.progress_total_seconds / 60).max(0) as u32;
    let goal_mins = s.daily_goal_minutes.max(1);
    let pct = (today_mins as f32 / goal_mins as f32).clamp(0.0, 1.0);

    // Daily goal bar card
    let mut goal_btns = row().key("goal-btns").gap(4.0).center_y();
    for &opt in &DAILY_GOAL_OPTIONS {
        goal_btns = goal_btns.child(
            Button::new(format!("{opt}m"))
                .size(ButtonSize::Small)
                .tone(if s.daily_goal_minutes == opt {
                    ButtonTone::Neutral
                } else {
                    ButtonTone::GhostMuted
                })
                .on_press(move |s: &mut StudioApp| s.set_daily_goal_minutes(opt))
                .build(p),
        );
    }

    let progress_track = el()
        .key("goal-track")
        .w_full()
        .h(6.0)
        .radius(3.0)
        .fill(if dark { p.k.light(0.08) } else { p.k.dark_a(0.08) })
        .child(
            el().key("goal-fill")
                .w_frac(pct)
                .h(6.0)
                .radius(3.0)
                .fill(if pct >= 1.0 {
                    Color::srgb(0x22_c5_5e)
                } else {
                    p.accent()
                }),
        );

    let goal_card = surface::apply(
        col()
            .key("daily-goal-card")
            .w_full()
            .padding(16.0)
            .gap(10.0)
            .child(
                row()
                    .key("goal-head")
                    .w_full()
                    .center_y()
                    .justify_between()
                    .child(
                        row()
                            .key("goal-left")
                            .gap(10.0)
                            .center_y()
                            .child(
                                text("META DIARIA")
                                    .key("goal-lbl")
                                    .font(p.tag())
                                    .color(p.faint()),
                            )
                            .child(
                                text(format!("{today_mins} / {goal_mins} min"))
                                    .key("goal-val")
                                    .font(p.tabular(p.strong()))
                                    .color(p.text()),
                            ),
                    )
                    .child(goal_btns),
            )
            .child(progress_track),
        p,
        SurfaceLevel::Card,
        p.m.radii.lg,
    );

    // Pieces list
    let header_row = row()
        .key("rep-header")
        .w_full()
        .center_y()
        .justify_between()
        .child(
            text("Repertorio")
                .key("rep-title")
                .font(p.title())
                .color(p.text()),
        )
        .child(
            Button::new("+ Guardar tempo actual")
                .size(ButtonSize::Small)
                .tone(ButtonTone::Primary)
                .on_press(|s: &mut StudioApp| s.add_current_as_repertoire_item())
                .build(p),
        );

    let mut list_col = col().key("rep-list").w_full().gap(0.0);
    if s.repertoire.is_empty() {
        list_col = list_col.child(
            col()
                .key("rep-empty")
                .w_full()
                .padding(28.0)
                .center()
                .gap(6.0)
                .child(
                    text("Sin piezas guardadas")
                        .key("rep-empty-title")
                        .font(p.strong())
                        .color(p.text()),
                )
                .child(
                    text("Guarda el BPM y compás actual para cargarlos en un clic.")
                        .key("rep-empty-sub")
                        .font(p.meta())
                        .color(p.muted()),
                ),
        );
    } else {
        for (idx, item) in s.repertoire.iter().enumerate() {
            if idx > 0 {
                list_col = list_col.child(
                    el().key(format!("rep-sep-{idx}"))
                        .w_full()
                        .h(p.hair.max(0.5))
                        .fill(rule_color)
                        .a11y_hidden(),
                );
            }
            let item_id = item.id.clone();
            let delete_id = item.id.clone();
            let row_el = row()
                .key(format!("rep-row-{idx}"))
                .w_full()
                .px(16.0)
                .py(12.0)
                .center_y()
                .justify_between()
                .child(
                    row()
                        .key(format!("rep-left-{idx}"))
                        .gap(12.0)
                        .center_y()
                        .child(
                            text(item.title.clone())
                                .key(format!("rep-name-{idx}"))
                                .font(p.row_title())
                                .color(p.text()),
                        )
                        .child(
                            el().key(format!("rep-bpm-wrap-{idx}")).child(
                                StatusPill::new(format!(
                                    "{} BPM · {}/{}",
                                    item.target_bpm, item.beats, item.note_value
                                ))
                                .tone(Tone::Neutral)
                                .compact(true)
                                .tabular(true)
                                .build(p),
                            ),
                        ),
                )
                .child(
                    row()
                        .key(format!("rep-actions-{idx}"))
                        .gap(6.0)
                        .center_y()
                        .child(
                            Button::new("Cargar")
                                .size(ButtonSize::Small)
                                .tone(ButtonTone::Neutral)
                                .on_press(move |s: &mut StudioApp| {
                                    s.load_repertoire_item(&item_id);
                                })
                                .build(p),
                        )
                        .child(
                            Button::new("Quitar")
                                .size(ButtonSize::Small)
                                .tone(ButtonTone::GhostMuted)
                                .on_press(move |s: &mut StudioApp| {
                                    s.remove_repertoire_item(&delete_id);
                                })
                                .build(p),
                        ),
                );
            list_col = list_col.child(row_el);
        }
    }

    let list_card = surface::apply(list_col, p, SurfaceLevel::Card, p.m.radii.lg);

    col()
        .key("repertoire-view")
        .grow(1.0)
        .w_full()
        .items_center()
        .py(28.0)
        .px(32.0)
        .child(
            col()
                .key("repertoire-inner")
                .w_full()
                .max_w(760.0)
                .gap(16.0)
                .child(header_row)
                .child(goal_card)
                .child(list_card),
        )
}
