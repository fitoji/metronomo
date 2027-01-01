#![forbid(unsafe_code)]

mod commands;
mod midi_drawer;
mod midi_replay;
mod midi_transport;
mod piano;
mod practice;
mod progress;
mod repertoire;
mod rhythm_eval;
mod roland;
mod roland_tones;
mod score;
mod score_model;
mod settings_modal;
mod shortcuts_modal;
mod state;
mod tone_browser;

use anomaly_rune_ui::surface::SurfaceLevel;
use anomaly_rune_ui::{
    Button, ButtonSize, ButtonTone, CommandPalette, DensityProfile, Paint, Segmented, StatusPill,
    Tone,
};
use metronomo_core::clock;
use rune::{App, AppSpec, Chrome, Cx, El, Key, KeyEvent, Tx, WindowOptions, col, el, row};
use state::{StudioApp, View};

fn on_key(s: &mut StudioApp, ev: &KeyEvent, tx: &mut Tx) -> bool {
    if ev.is_command('k') && !ev.mods.shift && !ev.mods.alt {
        s.palette.toggle();
        tx.instant();
        return true;
    }
    if ev.is_command('/') && !ev.mods.shift && !ev.mods.alt {
        s.shortcuts_open = !s.shortcuts_open;
        return true;
    }
    if ev.key == Key::Escape && s.shortcuts_open {
        s.shortcuts_open = false;
        return true;
    }
    if matches!(&ev.key, Key::Text(t) if t == " ") && !ev.mods.cmd && !ev.mods.ctrl && !s.palette.is_open() {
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
    if ev.is_command('p') && !ev.mods.shift && !ev.mods.alt {
        s.piano_open = !s.piano_open;
        return true;
    }
    if ev.is_command('m') && !ev.mods.shift && !ev.mods.alt {
        s.midi_drawer_open = !s.midi_drawer_open;
        if s.midi_drawer_open && !s.midi_connected {
            s.refresh_midi_ports();
        }
        return true;
    }
    if ev.is_command(',') && !ev.mods.shift && !ev.mods.alt {
        s.settings_open = !s.settings_open;
        return true;
    }
    if ev.key == Key::Escape && s.tone_browser_open {
        s.tone_browser_open = false;
        return true;
    }
    if ev.key == Key::Escape && s.settings_open {
        s.settings_open = false;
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

    let right_actions = row()
        .key("topbar-actions")
        .gap(6.0)
        .center_y()
        .child(
            Button::new("⌘K")
                .size(ButtonSize::Small)
                .tone(ButtonTone::GhostMuted)
                .on_press(|s: &mut StudioApp, tx: &mut Tx| {
                    s.palette.toggle();
                    tx.instant();
                })
                .build(p),
        )
        .child(
            Button::new("Piano")
                .size(ButtonSize::Small)
                .tone(if s.piano_open {
                    ButtonTone::Neutral
                } else {
                    ButtonTone::Ghost
                })
                .on_press(|s: &mut StudioApp| s.piano_open = !s.piano_open)
                .build(p),
        )
        .child(
            Button::new("MIDI")
                .size(ButtonSize::Small)
                .tone(if s.midi_drawer_open {
                    ButtonTone::Neutral
                } else {
                    ButtonTone::Ghost
                })
                .on_press(|s: &mut StudioApp| {
                    s.midi_drawer_open = !s.midi_drawer_open;
                    if s.midi_drawer_open && !s.midi_connected {
                        s.refresh_midi_ports();
                    }
                })
                .build(p),
        )
        .child(
            Button::new("Ajustes")
                .size(ButtonSize::Small)
                .tone(if s.settings_open {
                    ButtonTone::Neutral
                } else {
                    ButtonTone::Ghost
                })
                .on_press(|s: &mut StudioApp| s.settings_open = !s.settings_open)
                .build(p),
        )
        .child(theme_btn);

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
        .child(right_actions);

    let topbar_rule = el()
        .key("topbar-rule")
        .w_full()
        .h(p.hair.max(0.5))
        .fill(rule_color)
        .a11y_hidden();

    let body = match s.view {
        View::Practice => practice::view(s, p),
        View::Score => score::view(s, p),
        View::Repertoire => repertoire::view(s, p),
        View::Progress => progress::view(s, p),
    };

    let mut main_area = col()
        .key("main-area")
        .grow(1.0)
        .shrink()
        .min_w(0.0)
        .h_full()
        .clip_x()
        .child(body);
    if s.piano_open {
        main_area = main_area.child(piano::view(s, p));
    }

    let mut content_row = row()
        .key("content-row")
        .grow(1.0)
        .w_full()
        .child(main_area);
    if s.midi_drawer_open {
        content_row = content_row.child(midi_drawer::view(s, p));
    }

    let window = col()
        .key("root")
        .w_full()
        .h_full()
        .fill(canvas_bg)
        .child(topbar)
        .child(topbar_rule)
        .child(content_row);

    let mut layer = Vec::new();
    if s.tone_browser_open {
        layer.push(tone_browser::view(s, p));
    }
    if s.settings_open {
        layer.push(settings_modal::view(s, p));
    }
    if s.shortcuts_open {
        layer.push(shortcuts_modal::view(p));
    }
    if s.palette.is_open() {
        CommandPalette::new(
            &s.palette,
            commands::items(s),
            |s: &mut StudioApp| &mut s.palette,
            commands::run,
        )
        .placeholder("Ir a vista, pieza, tono o comando…")
        .mount(p, &mut layer);
    }

    rune_kit::root(window, layer)
}

fn spec() -> AppSpec<StudioApp> {
    AppSpec {
        min_size: Some((900.0, 620.0)),
        scenes: &[
            ("dark", |s| s.dark = Some(true)),
            ("light", |s| s.dark = Some(false)),
            ("playing", |s| s.enter_playing_scene()),
            ("rhythm", |s| s.enter_rhythm_scene()),
            ("piano", |s| s.enter_piano_scene()),
            ("piano-88", |s| {
                s.enter_piano_scene();
                s.piano_range = state::PianoRange::Full88;
            }),
            ("midi-drawer", |s| s.enter_midi_drawer_scene()),
            ("partitura", |s| s.enter_score_scene()),
            ("repertorio", |s| s.enter_repertoire_scene()),
            ("progreso", |s| s.enter_progress_scene()),
            ("settings", |s| s.enter_settings_scene()),
            ("tones", |s| {
                s.enter_midi_drawer_scene();
                s.tone_browser_open = true;
            }),
            ("palette", |s| {
                s.headless_scene = true;
                s.palette.open();
            }),
            ("shortcuts", |s| {
                s.headless_scene = true;
                s.shortcuts_open = true;
            }),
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
