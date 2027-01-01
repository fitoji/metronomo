#![forbid(unsafe_code)]

mod practice;
mod state;

use anomaly_rune_ui::surface::SurfaceLevel;
use anomaly_rune_ui::{
    Button, ButtonSize, ButtonTone, DensityProfile, Paint, Segmented, StatusPill, Tone,
};
use metronomo_core::clock;
use rune::{App, AppSpec, Chrome, Cx, El, Key, KeyEvent, Tx, WindowOptions, col, el, row, text};
use state::{StudioApp, View};

fn on_key(s: &mut StudioApp, ev: &KeyEvent, tx: &mut Tx) -> bool {
    if matches!(&ev.key, Key::Text(t) if t == " ") && !ev.mods.cmd && !ev.mods.ctrl {
        s.toggle_play(tx);
        return true;
    }
    if ev.key == Key::Up {
        s.nudge_bpm(if ev.mods.shift { 5 } else { 1 });
        return true;
    }
    if ev.key == Key::Down {
        s.nudge_bpm(if ev.mods.shift { -5 } else { -1 });
        return true;
    }
    if matches!(&ev.key, Key::Text(t) if t.eq_ignore_ascii_case("t")) && !ev.mods.cmd && !ev.mods.ctrl {
        s.tap_tempo();
        return true;
    }
    if matches!(&ev.key, Key::Text(t) if t.eq_ignore_ascii_case("m")) && !ev.mods.cmd && !ev.mods.ctrl {
        s.toggle_mute();
        return true;
    }
    if ev.is_command('d') && !ev.mods.shift && !ev.mods.alt {
        s.dark = Some(!s.dark.unwrap_or(true));
        return true;
    }
    if !ev.mods.shift
        && !ev.mods.alt
        && let Key::Command(digit) = ev.key
        && let Some(view) = View::from_digit(digit)
    {
        s.view = view;
        return true;
    }
    false
}

fn poll(s: &mut StudioApp, now: f64, tx: &mut Tx) -> bool {
    s.tick(now, tx)
}

fn view(s: &StudioApp, cx: &mut Cx<StudioApp>) -> El {
    cx.keyboard_focus_only();
    let p = Paint::from_cx(cx, s.dark, DensityProfile::Utility);
    let dark = p.dark();

    let switcher = Segmented::new("view-switcher", &View::LABELS, Some(s.view.index()))
        .label("Vistas")
        .on_pick(|s: &mut StudioApp, index, _| {
            if let Some(v) = View::from_index(index) {
                s.view = v;
            }
        })
        .build(p);

    let status_pill = if s.playing {
        StatusPill::new(format!("{} BPM · {}", s.bpm, s.time_signature.label()))
            .tone(Tone::Success)
            .dot(true)
            .tabular(true)
            .build(p)
    } else {
        StatusPill::new("Listo · MIDI")
            .tone(Tone::Muted)
            .dot(false)
            .build(p)
    };

    let theme_btn = Button::new(if dark { "Claro" } else { "Oscuro" })
        .size(ButtonSize::Small)
        .tone(ButtonTone::Ghost)
        .on_press(|s: &mut StudioApp| s.dark = Some(!s.dark.unwrap_or(true)))
        .build(p);

    let rule_color = if dark { p.k.light(0.08) } else { p.k.dark_a(0.08) };
    let panel_bg = SurfaceLevel::Panel.fill(p);
    let canvas_bg = if dark {
        rune::Color::srgb(0x11_11_13)
    } else {
        rune::Color::srgb(0xf6_f6_f7)
    };

    // Unified 52 px macOS topbar
    let topbar = row()
        .key("topbar")
        .h(52.0)
        .w_full()
        .pl(88.0) // leave space for macOS traffic lights
        .pr(16.0)
        .center_y()
        .justify_between()
        .fill(panel_bg)
        .child(switcher)
        .child(status_pill)
        .child(theme_btn);

    let topbar_rule = el()
        .key("topbar-rule")
        .w_full()
        .h(p.hair.max(0.5))
        .fill(rule_color)
        .a11y_hidden();

    let body = match s.view {
        View::Practice => practice::view(s, p),
        other => col()
            .key("placeholder-view")
            .grow(1.0)
            .w_full()
            .center()
            .gap(8.0)
            .child(
                text(other.label())
                    .key("view-title")
                    .font(p.title())
                    .color(p.text()),
            )
            .child(
                text("Próxima fase del plan Rune")
                    .key("view-subtitle")
                    .font(p.meta())
                    .color(p.muted()),
            ),
    };

    let window = col()
        .key("root")
        .w_full()
        .h_full()
        .fill(canvas_bg)
        .child(topbar)
        .child(topbar_rule)
        .child(body);

    rune_kit::root(window, Vec::new())
}

fn spec() -> AppSpec<StudioApp> {
    AppSpec {
        min_size: Some((900.0, 620.0)),
        scenes: &[
            ("dark", |s| s.dark = Some(true)),
            ("light", |s| s.dark = Some(false)),
            ("playing", |s| s.enter_playing_scene()),
            ("partitura", |s| s.view = View::Score),
            ("repertorio", |s| s.view = View::Repertoire),
            ("progreso", |s| s.view = View::Progress),
        ],
        fonts: rune_theme_opencode::FONTS,
        families: rune_theme_opencode::FAMILIES,
        poll: Some(poll),
        on_key: Some(on_key),
        ..AppSpec::new("Metrónomo Fito", (1080.0, 740.0), StudioApp::default, view)
    }
}

fn app() -> App<StudioApp> {
    native_gpu(
        App::new(spec())
            .chrome(Chrome {
                full_size_content: true,
                traffic_lights: Some((22.0, 22.0)),
                drag_regions: true,
            })
            .window_options(WindowOptions::default().min_size((900.0, 620.0)).resizable(true)),
    )
}

#[cfg(target_os = "macos")]
fn native_gpu(app: App<StudioApp>) -> App<StudioApp> {
    app.gpu_backend(rune::GpuBackend::Metal)
}

#[cfg(not(target_os = "macos"))]
fn native_gpu(app: App<StudioApp>) -> App<StudioApp> {
    app
}

fn main() {
    clock::init_clock();
    app().run();
}
