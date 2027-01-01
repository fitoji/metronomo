use anomaly_rune_ui::PaletteItem;
use rune::Tx;
use rune_theme_opencode::icons;

use crate::roland_tones::ALL_TONES;
use crate::state::{MetronomeEngine, StudioApp, View};

pub fn items(s: &StudioApp) -> Vec<PaletteItem> {
    let mut list = vec![
        PaletteItem::new("go-practice", "Ir a Práctica", "Vistas")
            .icon(&icons::STATUS)
            .keys(&["⌘", "1"])
            .aliases(&["metronomo", "bpm", "pomodoro"]),
        PaletteItem::new("go-score", "Ir a Partitura", "Vistas")
            .icon(&icons::CODE_LINES)
            .keys(&["⌘", "2"])
            .aliases(&["pentagrama", "acordes", "mid"]),
        PaletteItem::new("go-repertoire", "Ir a Repertorio", "Vistas")
            .icon(&icons::BULLET_LIST)
            .keys(&["⌘", "3"])
            .aliases(&["piezas", "meta", "lista"]),
        PaletteItem::new("go-progress", "Ir a Progreso", "Vistas")
            .icon(&icons::CHECKLIST)
            .keys(&["⌘", "4"])
            .aliases(&["estadisticas", "historial", "usuarios"]),
        PaletteItem::new(
            "toggle-play",
            if s.playing {
                "Detener metrónomo"
            } else {
                "Iniciar metrónomo"
            },
            "Metrónomo",
        )
        .icon(if s.playing {
            &icons::STOP
        } else {
            &icons::ARROW_RIGHT
        })
        .keys(&["Space"]),
        PaletteItem::new("tap-tempo", "Tap Tempo", "Metrónomo")
            .icon(&icons::STATUS)
            .keys(&["T"]),
        PaletteItem::new(
            "toggle-mute",
            if s.muted { "Activar audio" } else { "Silenciar audio" },
            "Metrónomo",
        )
        .icon(&icons::SLIDERS)
        .keys(&["M"]),
        PaletteItem::new("engine-app", "Motor de metrónomo: App (cpal)", "Metrónomo")
            .icon(&icons::SLIDERS)
            .aliases(&["audio", "rust", "app"]),
        PaletteItem::new("engine-piano", "Motor de metrónomo: Piano FP-30X", "Metrónomo")
            .icon(&icons::SLIDERS)
            .aliases(&["roland", "hardware", "piano"]),
        PaletteItem::new("toggle-piano", "Mostrar / ocultar Piano Dock", "Ventana")
            .icon(&icons::LAYOUT_BOTTOM)
            .keys(&["⌘", "P"]),
        PaletteItem::new("toggle-midi", "Mostrar / ocultar Panel MIDI / FP-30X", "Ventana")
            .icon(&icons::LAYOUT_RIGHT)
            .keys(&["⌘", "M"]),
        PaletteItem::new("open-tones", "Explorar todos los sonidos FP-30X (153)", "Roland FP-30X")
            .icon(&icons::MAGNIFYING_GLASS)
            .aliases(&["tonos", "voces", "presets", "gm2"]),
        PaletteItem::new("open-settings", "Abrir Ajustes", "Ventana")
            .icon(&icons::SLIDERS)
            .keys(&["⌘", ","]),
        PaletteItem::new("open-shortcuts", "Atajos de teclado", "Ventana")
            .icon(&icons::PROMPT)
            .keys(&["⌘", "/"]),
        PaletteItem::new("toggle-theme", "Alternar modo Claro / Oscuro", "Ventana")
            .icon(&icons::APPEARANCE)
            .keys(&["⌘", "D"]),
    ];

    for piece in &s.repertoire {
        list.push(
            PaletteItem::new(
                format!("rep:{}", piece.id),
                piece.title.clone(),
                "Repertorio",
            )
            .icon(&icons::BULLET_LIST)
            .subtitle(format!(
                "{} BPM · {}/{}",
                piece.target_bpm, piece.beats, piece.note_value
            )),
        );
    }

    // Add core internal FP-30X tones (Piano, E.Piano, Organ, Strings) for quick jump
    for (idx, tone) in ALL_TONES.iter().enumerate().take(36) {
        list.push(
            PaletteItem::new(format!("tone:{idx}"), tone.name, "Sonidos FP-30X")
                .icon(&icons::SLIDERS),
        );
    }

    list
}

pub fn run(s: &mut StudioApp, id: &str, tx: &mut Tx) {
    if let Some(rep_id) = id.strip_prefix("rep:") {
        s.load_repertoire_item(rep_id);
        return;
    }
    if let Some(tone_str) = id.strip_prefix("tone:")
        && let Ok(idx) = tone_str.parse::<usize>()
    {
        s.select_roland_tone(idx);
        return;
    }

    match id {
        "go-practice" => s.view = View::Practice,
        "go-score" => s.view = View::Score,
        "go-repertoire" => s.view = View::Repertoire,
        "go-progress" => s.view = View::Progress,
        "toggle-play" => s.toggle_play(tx),
        "tap-tempo" => s.tap_tempo(),
        "toggle-mute" => s.toggle_mute(),
        "engine-app" => s.set_metronome_engine(MetronomeEngine::App, tx),
        "engine-piano" => s.set_metronome_engine(MetronomeEngine::Piano, tx),
        "toggle-piano" => s.piano_open = !s.piano_open,
        "toggle-midi" => {
            s.midi_drawer_open = !s.midi_drawer_open;
            if s.midi_drawer_open && !s.midi_connected {
                s.refresh_midi_ports();
            }
        }
        "open-tones" => s.tone_browser_open = true,
        "open-settings" => s.settings_open = true,
        "open-shortcuts" => s.shortcuts_open = true,
        "toggle-theme" => {
            s.dark = Some(!s.dark.unwrap_or(true));
            s.save_settings_file();
        }
        _ => {}
    }
}
