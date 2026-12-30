export const ROLAND_TONE_CATEGORIES = [
  'Piano',
  'E.Piano',
  'Organ',
  'Strings',
  'Pad',
  'Synth',
  'Other',
  'Drums',
  'GM2',
] as const;

export type RolandToneCategory = (typeof ROLAND_TONE_CATEGORIES)[number];

export const ROLAND_TONE_CATEGORY_LABELS: Record<RolandToneCategory, string> = {
  Piano: 'Piano',
  'E.Piano': 'Piano eléctrico',
  Organ: 'Órgano',
  Strings: 'Cuerdas',
  Pad: 'Pad',
  Synth: 'Sintetizador',
  Other: 'Otros',
  Drums: 'Batería',
  GM2: 'GM2',
};

export interface RolandTonePreset {
  id: string;
  name: string;
  category: RolandToneCategory;
  msb: number;
  lsb: number;
  pc: number;
}

export const ROLAND_FP30X_DEFAULT_OUTPUT_CHANNEL = 4;

export const ROLAND_FP30X_QUICK_TONE_IDS = [
  'fp30x-concert-piano',
  'fp30x-ballad-piano',
  'fp30x-1976-suitcase',
  'fp30x-rich-strings',
] as const;

export const ROLAND_FP30X_TONES: readonly RolandTonePreset[] = [
  { id: 'fp30x-concert-piano', name: 'Concert Piano', category: 'Piano', msb: 0, lsb: 68, pc: 1 },
  { id: 'fp30x-ballad-piano', name: 'Ballad Piano', category: 'Piano', msb: 16, lsb: 67, pc: 1 },
  { id: 'fp30x-mellow-piano', name: 'Mellow Piano', category: 'Piano', msb: 4, lsb: 64, pc: 1 },
  { id: 'fp30x-bright-piano', name: 'Bright Piano', category: 'Piano', msb: 8, lsb: 66, pc: 2 },
  { id: 'fp30x-upright-piano', name: 'Upright Piano', category: 'Piano', msb: 16, lsb: 64, pc: 1 },
  { id: 'fp30x-mellow-upright', name: 'Mellow Upright', category: 'Piano', msb: 1, lsb: 65, pc: 1 },
  { id: 'fp30x-bright-upright', name: 'Bright Upright', category: 'Piano', msb: 1, lsb: 66, pc: 1 },
  { id: 'fp30x-rock-piano', name: 'Rock Piano', category: 'Piano', msb: 8, lsb: 64, pc: 3 },

  { id: 'fp30x-1976-suitcase', name: '1976SuitCase', category: 'E.Piano', msb: 8, lsb: 71, pc: 5 },
  { id: 'fp30x-wurly-200', name: 'Wurly 200', category: 'E.Piano', msb: 25, lsb: 64, pc: 5 },
  { id: 'fp30x-phase-ep-mix', name: 'Phase EP Mix', category: 'E.Piano', msb: 8, lsb: 68, pc: 5 },
  { id: 'fp30x-80s-fm-ep', name: "80's FM EP", category: 'E.Piano', msb: 0, lsb: 68, pc: 6 },
  { id: 'fp30x-clav', name: 'Clav.', category: 'E.Piano', msb: 121, lsb: 0, pc: 8 },
  { id: 'fp30x-vibraphone', name: 'Vibraphone', category: 'E.Piano', msb: 121, lsb: 0, pc: 12 },
  { id: 'fp30x-celesta', name: 'Celesta', category: 'E.Piano', msb: 121, lsb: 0, pc: 9 },

  { id: 'fp30x-b-organ-slow', name: 'B.Organ Slow', category: 'Organ', msb: 1, lsb: 65, pc: 19 },
  { id: 'fp30x-combo-jz-org', name: 'Combo Jz.Org', category: 'Organ', msb: 0, lsb: 70, pc: 19 },
  { id: 'fp30x-ballad-organ', name: 'Ballad Organ', category: 'Organ', msb: 0, lsb: 69, pc: 19 },
  { id: 'fp30x-gospel-spin', name: 'Gospel Spin', category: 'Organ', msb: 0, lsb: 71, pc: 17 },
  { id: 'fp30x-full-stops', name: 'Full Stops', category: 'Organ', msb: 0, lsb: 69, pc: 17 },
  { id: 'fp30x-mellow-bars', name: 'Mellow Bars', category: 'Organ', msb: 32, lsb: 68, pc: 17 },
  { id: 'fp30x-lower-organ', name: 'Lower Organ', category: 'Organ', msb: 0, lsb: 66, pc: 17 },
  { id: 'fp30x-light-organ', name: 'Light Organ', category: 'Organ', msb: 32, lsb: 69, pc: 17 },
  { id: 'fp30x-pipe-organ', name: 'Pipe Organ', category: 'Organ', msb: 8, lsb: 70, pc: 20 },
  { id: 'fp30x-nason-flt-8', name: "Nason Flt 8'", category: 'Organ', msb: 16, lsb: 66, pc: 20 },
  { id: 'fp30x-church-organ-1', name: 'ChurchOrgan1', category: 'Organ', msb: 0, lsb: 66, pc: 20 },
  { id: 'fp30x-church-organ-2', name: 'ChurchOrgan2', category: 'Organ', msb: 8, lsb: 69, pc: 20 },
  { id: 'fp30x-accordion', name: 'Accordion 1', category: 'Organ', msb: 121, lsb: 0, pc: 22 },

  { id: 'fp30x-epic-strings', name: 'Epic Strings', category: 'Strings', msb: 1, lsb: 67, pc: 49 },
  { id: 'fp30x-rich-strings', name: 'Rich Strings', category: 'Strings', msb: 0, lsb: 71, pc: 50 },
  { id: 'fp30x-symphonic-str-1', name: 'SymphonicStr1', category: 'Strings', msb: 1, lsb: 67, pc: 50 },
  { id: 'fp30x-symphonic-str-2', name: 'SymphonicStr2', category: 'Strings', msb: 1, lsb: 65, pc: 50 },
  { id: 'fp30x-orchestra', name: 'Orchestra', category: 'Strings', msb: 8, lsb: 66, pc: 49 },
  { id: 'fp30x-string-trio', name: 'String Trio', category: 'Strings', msb: 0, lsb: 64, pc: 41 },
  { id: 'fp30x-harpiness', name: 'Harpiness', category: 'Strings', msb: 0, lsb: 70, pc: 47 },
  { id: 'fp30x-orchestra-brs', name: 'OrchestraBrs', category: 'Strings', msb: 1, lsb: 66, pc: 61 },

  { id: 'fp30x-super-synpad', name: 'Super SynPad', category: 'Pad', msb: 1, lsb: 71, pc: 90 },
  { id: 'fp30x-choir-aahs-1', name: 'Choir Aahs 1', category: 'Pad', msb: 8, lsb: 71, pc: 53 },
  { id: 'fp30x-choir-aahs-2', name: 'Choir Aahs 2', category: 'Pad', msb: 8, lsb: 72, pc: 53 },
  { id: 'fp30x-d50-stackpad', name: 'D50 StackPad', category: 'Pad', msb: 1, lsb: 64, pc: 89 },
  { id: 'fp30x-jp8-strings', name: 'JP8 Strings', category: 'Pad', msb: 0, lsb: 68, pc: 51 },
  { id: 'fp30x-soft-pad', name: 'Soft Pad', category: 'Pad', msb: 0, lsb: 64, pc: 90 },
  { id: 'fp30x-solina', name: 'Solina', category: 'Pad', msb: 0, lsb: 66, pc: 51 },

  { id: 'fp30x-super-saw', name: 'Super Saw', category: 'Synth', msb: 8, lsb: 67, pc: 82 },
  { id: 'fp30x-trancy-synth', name: 'Trancy Synth', category: 'Synth', msb: 1, lsb: 65, pc: 91 },
  { id: 'fp30x-flip-pad', name: 'Flip Pad', category: 'Synth', msb: 1, lsb: 64, pc: 91 },

  { id: 'fp30x-jazz-scat', name: 'Jazz Scat', category: 'Other', msb: 0, lsb: 65, pc: 55 },
  { id: 'fp30x-compd-jbass', name: "Comp'd JBass", category: 'Other', msb: 0, lsb: 66, pc: 34 },
  { id: 'fp30x-nylon-str-gt', name: 'Nylon-str.Gt', category: 'Other', msb: 121, lsb: 0, pc: 25 },
  { id: 'fp30x-steel-str-gt', name: 'Steel-str.Gt', category: 'Other', msb: 121, lsb: 0, pc: 26 },
  { id: 'fp30x-acoustic-bass', name: 'AcousticBass', category: 'Other', msb: 121, lsb: 0, pc: 33 },
  { id: 'fp30x-abass-cymbl', name: 'A.Bass+Cymbl', category: 'Other', msb: 0, lsb: 66, pc: 33 },

  { id: 'fp30x-drum-standard-set', name: 'Standard Set', category: 'Drums', msb: 120, lsb: 0, pc: 1 },
  { id: 'fp30x-drum-room-set', name: 'Room Set', category: 'Drums', msb: 120, lsb: 0, pc: 9 },
  { id: 'fp30x-drum-power-set', name: 'Power Set', category: 'Drums', msb: 120, lsb: 0, pc: 17 },
  { id: 'fp30x-drum-electric-set', name: 'Electric Set', category: 'Drums', msb: 120, lsb: 0, pc: 25 },
  { id: 'fp30x-drum-analog-set', name: 'Analog Set', category: 'Drums', msb: 120, lsb: 0, pc: 26 },
  { id: 'fp30x-drum-jazz-set', name: 'Jazz Set', category: 'Drums', msb: 120, lsb: 0, pc: 33 },
  { id: 'fp30x-drum-brush-set', name: 'Brush Set', category: 'Drums', msb: 120, lsb: 0, pc: 41 },
  { id: 'fp30x-drum-orchestra-set', name: 'Orchestra Set', category: 'Drums', msb: 120, lsb: 0, pc: 49 },
  { id: 'fp30x-drum-sfx-set', name: 'SFX Set', category: 'Drums', msb: 120, lsb: 0, pc: 57 },

  { id: 'fp30x-gm2-piano-1', name: 'Piano 1', category: 'GM2', msb: 121, lsb: 0, pc: 1 },
  { id: 'fp30x-gm2-piano-1w', name: 'Piano 1w', category: 'GM2', msb: 121, lsb: 1, pc: 1 },
  { id: 'fp30x-gm2-piano-1d', name: 'Piano 1d', category: 'GM2', msb: 121, lsb: 2, pc: 1 },
  { id: 'fp30x-gm2-piano-2', name: 'Piano 2', category: 'GM2', msb: 121, lsb: 0, pc: 2 },
  { id: 'fp30x-gm2-piano-2w', name: 'Piano 2w', category: 'GM2', msb: 121, lsb: 1, pc: 2 },
  { id: 'fp30x-gm2-piano-3', name: 'Piano 3', category: 'GM2', msb: 121, lsb: 0, pc: 3 },
  { id: 'fp30x-gm2-piano-3w', name: 'Piano 3w', category: 'GM2', msb: 121, lsb: 1, pc: 3 },
  { id: 'fp30x-gm2-honky-tonk', name: 'Honky-tonk', category: 'GM2', msb: 121, lsb: 0, pc: 4 },
  { id: 'fp30x-gm2-honky-tonk-w', name: 'Honky-tonk w', category: 'GM2', msb: 121, lsb: 1, pc: 4 },
  { id: 'fp30x-gm2-epiano-1', name: 'E.Piano 1', category: 'GM2', msb: 121, lsb: 0, pc: 5 },
  { id: 'fp30x-gm2-detuned-ep-1', name: 'Detuned EP 1', category: 'GM2', msb: 121, lsb: 1, pc: 5 },
  { id: 'fp30x-gm2-vintage-ep', name: 'Vintage EP', category: 'GM2', msb: 121, lsb: 2, pc: 5 },
  { id: 'fp30x-gm2-60s-epiano', name: "60's E.Piano", category: 'GM2', msb: 121, lsb: 3, pc: 5 },
  { id: 'fp30x-gm2-epiano-2', name: 'E.Piano 2', category: 'GM2', msb: 121, lsb: 0, pc: 6 },
  { id: 'fp30x-gm2-detuned-ep-2', name: 'Detuned EP 2', category: 'GM2', msb: 121, lsb: 1, pc: 6 },
  { id: 'fp30x-gm2-st-fm-ep', name: 'St.FM EP', category: 'GM2', msb: 121, lsb: 2, pc: 6 },
  { id: 'fp30x-gm2-ep-legend', name: 'EP Legend', category: 'GM2', msb: 121, lsb: 3, pc: 6 },
  { id: 'fp30x-gm2-ep-phaser', name: 'EP Phaser', category: 'GM2', msb: 121, lsb: 4, pc: 6 },
  { id: 'fp30x-gm2-harpsi', name: 'Harpsi.', category: 'GM2', msb: 121, lsb: 0, pc: 7 },
  { id: 'fp30x-gm2-coupled-hps', name: 'Coupled Hps.', category: 'GM2', msb: 121, lsb: 1, pc: 7 },
  { id: 'fp30x-gm2-harpsi-w', name: 'Harpsi.w', category: 'GM2', msb: 121, lsb: 2, pc: 7 },
  { id: 'fp30x-gm2-harpsi-o', name: 'Harpsi.o', category: 'GM2', msb: 121, lsb: 3, pc: 7 },
  { id: 'fp30x-gm2-pulse-clav', name: 'Pulse Clav.', category: 'GM2', msb: 121, lsb: 1, pc: 8 },
  { id: 'fp30x-gm2-glockenspiel', name: 'Glockenspiel', category: 'GM2', msb: 121, lsb: 0, pc: 10 },
  { id: 'fp30x-gm2-music-box', name: 'Music Box', category: 'GM2', msb: 121, lsb: 0, pc: 11 },
  { id: 'fp30x-gm2-vibraphone-w', name: 'Vibraphone w', category: 'GM2', msb: 121, lsb: 1, pc: 12 },
  { id: 'fp30x-gm2-marimba', name: 'Marimba', category: 'GM2', msb: 121, lsb: 0, pc: 13 },
  { id: 'fp30x-gm2-marimba-w', name: 'Marimba w', category: 'GM2', msb: 121, lsb: 1, pc: 13 },
  { id: 'fp30x-gm2-xylophone', name: 'Xylophone', category: 'GM2', msb: 121, lsb: 0, pc: 14 },
  { id: 'fp30x-gm2-tubular-bells', name: 'TubularBells', category: 'GM2', msb: 121, lsb: 0, pc: 15 },
  { id: 'fp30x-gm2-church-bell', name: 'Church Bell', category: 'GM2', msb: 121, lsb: 1, pc: 15 },
  { id: 'fp30x-gm2-carillon', name: 'Carillon', category: 'GM2', msb: 121, lsb: 2, pc: 15 },
  { id: 'fp30x-gm2-santur', name: 'Santur', category: 'GM2', msb: 121, lsb: 0, pc: 16 },
  { id: 'fp30x-gm2-organ-1', name: 'Organ 1', category: 'GM2', msb: 121, lsb: 0, pc: 17 },
  { id: 'fp30x-gm2-tremolo-organ', name: 'TremoloOrgan', category: 'GM2', msb: 121, lsb: 1, pc: 17 },
  { id: 'fp30x-gm2-60s-organ', name: "60's Organ", category: 'GM2', msb: 121, lsb: 2, pc: 17 },
  { id: 'fp30x-gm2-organ-2', name: 'Organ 2', category: 'GM2', msb: 121, lsb: 3, pc: 17 },
  { id: 'fp30x-gm2-perc-organ-1', name: 'Perc.Organ 1', category: 'GM2', msb: 121, lsb: 0, pc: 18 },
  { id: 'fp30x-gm2-chorus-organ', name: 'Chorus Organ', category: 'GM2', msb: 121, lsb: 1, pc: 18 },
  { id: 'fp30x-gm2-perc-organ-2', name: 'Perc.Organ 2', category: 'GM2', msb: 121, lsb: 2, pc: 18 },
  { id: 'fp30x-gm2-rock-organ', name: 'Rock Organ', category: 'GM2', msb: 121, lsb: 0, pc: 19 },
  { id: 'fp30x-gm2-church-org-1', name: 'Church Org.1', category: 'GM2', msb: 121, lsb: 0, pc: 20 },
  { id: 'fp30x-gm2-church-org-2', name: 'Church Org.2', category: 'GM2', msb: 121, lsb: 1, pc: 20 },
  { id: 'fp30x-gm2-church-org-3', name: 'Church Org.3', category: 'GM2', msb: 121, lsb: 2, pc: 20 },
  { id: 'fp30x-gm2-reed-organ', name: 'Reed Organ', category: 'GM2', msb: 121, lsb: 0, pc: 21 },
  { id: 'fp30x-gm2-puff-organ', name: 'Puff Organ', category: 'GM2', msb: 121, lsb: 1, pc: 21 },
  { id: 'fp30x-gm2-accordion-2', name: 'Accordion 2', category: 'GM2', msb: 121, lsb: 1, pc: 22 },
  { id: 'fp30x-gm2-harmonica', name: 'Harmonica', category: 'GM2', msb: 121, lsb: 0, pc: 23 },
  { id: 'fp30x-gm2-bandoneon', name: 'Bandoneon', category: 'GM2', msb: 121, lsb: 0, pc: 24 },
  { id: 'fp30x-gm2-ukulele', name: 'Ukulele', category: 'GM2', msb: 121, lsb: 1, pc: 25 },
  { id: 'fp30x-gm2-nylon-gt-o', name: 'Nylon Gt o', category: 'GM2', msb: 121, lsb: 2, pc: 25 },
  { id: 'fp30x-gm2-nylon-gt-2', name: 'Nylon Gt 2', category: 'GM2', msb: 121, lsb: 3, pc: 25 },
  { id: 'fp30x-gm2-12-str-gt', name: '12-str.Gt', category: 'GM2', msb: 121, lsb: 1, pc: 26 },
  { id: 'fp30x-gm2-mandolin', name: 'Mandolin', category: 'GM2', msb: 121, lsb: 2, pc: 26 },
  { id: 'fp30x-gm2-steel-body', name: 'Steel+Body', category: 'GM2', msb: 121, lsb: 3, pc: 26 },
  { id: 'fp30x-gm2-jazz-guitar', name: 'Jazz Guitar', category: 'GM2', msb: 121, lsb: 0, pc: 27 },
  { id: 'fp30x-gm2-hawaiian-gt', name: 'Hawaiian Gt', category: 'GM2', msb: 121, lsb: 1, pc: 27 },
  { id: 'fp30x-gm2-clean-guitar', name: 'Clean Guitar', category: 'GM2', msb: 121, lsb: 0, pc: 28 },
  { id: 'fp30x-gm2-chorus-gt-1', name: 'Chorus Gt 1', category: 'GM2', msb: 121, lsb: 1, pc: 28 },
  { id: 'fp30x-gm2-mid-tone-gt', name: 'Mid Tone Gt', category: 'GM2', msb: 121, lsb: 2, pc: 28 },
  { id: 'fp30x-gm2-muted-guitar', name: 'Muted Guitar', category: 'GM2', msb: 121, lsb: 0, pc: 29 },
  { id: 'fp30x-gm2-funk-guitar-1', name: 'Funk Guitar1', category: 'GM2', msb: 121, lsb: 1, pc: 29 },
  { id: 'fp30x-gm2-funk-guitar-2', name: 'Funk Guitar2', category: 'GM2', msb: 121, lsb: 2, pc: 29 },
  { id: 'fp30x-gm2-chorus-gt-2', name: 'Chorus Gt 2', category: 'GM2', msb: 121, lsb: 3, pc: 29 },
  { id: 'fp30x-gm2-overdrive-gt', name: 'Overdrive Gt', category: 'GM2', msb: 121, lsb: 0, pc: 30 },
  { id: 'fp30x-gm2-guitar-pinch', name: 'Guitar Pinch', category: 'GM2', msb: 121, lsb: 1, pc: 30 },
  { id: 'fp30x-gm2-distortion-gt', name: 'DistortionGt', category: 'GM2', msb: 121, lsb: 0, pc: 31 },
  { id: 'fp30x-gm2-gt-feedback-1', name: 'Gt Feedback1', category: 'GM2', msb: 121, lsb: 1, pc: 31 },
  { id: 'fp30x-gm2-dist-rhy-gt', name: 'Dist.Rhy Gt', category: 'GM2', msb: 121, lsb: 2, pc: 31 },
  { id: 'fp30x-gm2-gt-harmonics', name: 'Gt Harmonics', category: 'GM2', msb: 121, lsb: 0, pc: 32 },
  { id: 'fp30x-gm2-gt-feedback-2', name: 'Gt Feedback2', category: 'GM2', msb: 121, lsb: 1, pc: 32 },
  { id: 'fp30x-gm2-fingered-bass', name: 'FingeredBass', category: 'GM2', msb: 121, lsb: 0, pc: 34 },
  { id: 'fp30x-gm2-finger-slap', name: 'Finger Slap', category: 'GM2', msb: 121, lsb: 1, pc: 34 },
  { id: 'fp30x-gm2-picked-bass', name: 'Picked Bass', category: 'GM2', msb: 121, lsb: 0, pc: 35 },
  { id: 'fp30x-gm2-fretless-bass', name: 'FretlessBass', category: 'GM2', msb: 121, lsb: 0, pc: 36 },
  { id: 'fp30x-gm2-slap-bass-1', name: 'Slap Bass 1', category: 'GM2', msb: 121, lsb: 0, pc: 37 },
  { id: 'fp30x-gm2-slap-bass-2', name: 'Slap Bass 2', category: 'GM2', msb: 121, lsb: 0, pc: 38 },
  { id: 'fp30x-gm2-synth-bass-1', name: 'Synth Bass 1', category: 'GM2', msb: 121, lsb: 0, pc: 39 },
  { id: 'fp30x-gm2-warm-syn-bass', name: 'WarmSyn.Bass', category: 'GM2', msb: 121, lsb: 1, pc: 39 },
  { id: 'fp30x-gm2-synth-bass-3', name: 'Synth Bass 3', category: 'GM2', msb: 121, lsb: 2, pc: 39 },
  { id: 'fp30x-gm2-clav-bass', name: 'Clav.Bass', category: 'GM2', msb: 121, lsb: 3, pc: 39 },
  { id: 'fp30x-gm2-hammer-bass', name: 'Hammer Bass', category: 'GM2', msb: 121, lsb: 4, pc: 39 },
  { id: 'fp30x-gm2-synth-bass-2', name: 'Synth Bass 2', category: 'GM2', msb: 121, lsb: 0, pc: 40 },
  { id: 'fp30x-gm2-synth-bass-4', name: 'Synth Bass 4', category: 'GM2', msb: 121, lsb: 1, pc: 40 },
  { id: 'fp30x-gm2-rubber-syn-bs', name: 'RubberSyn.Bs', category: 'GM2', msb: 121, lsb: 2, pc: 40 },
  { id: 'fp30x-gm2-attack-pulse', name: 'Attack Pulse', category: 'GM2', msb: 121, lsb: 3, pc: 40 },
  { id: 'fp30x-gm2-violin', name: 'Violin', category: 'GM2', msb: 121, lsb: 0, pc: 41 },
  { id: 'fp30x-gm2-slow-violin', name: 'Slow Violin', category: 'GM2', msb: 121, lsb: 1, pc: 41 },
  { id: 'fp30x-gm2-viola', name: 'Viola', category: 'GM2', msb: 121, lsb: 0, pc: 42 },
  { id: 'fp30x-gm2-cello', name: 'Cello', category: 'GM2', msb: 121, lsb: 0, pc: 43 },
  { id: 'fp30x-gm2-contrabass', name: 'Contrabass', category: 'GM2', msb: 121, lsb: 0, pc: 44 },
  { id: 'fp30x-gm2-tremolo-str', name: 'Tremolo Str.', category: 'GM2', msb: 121, lsb: 0, pc: 45 },
];

const TONES_BY_CATEGORY: Record<RolandToneCategory, readonly RolandTonePreset[]> = {
  Piano: ROLAND_FP30X_TONES.filter((t) => t.category === 'Piano'),
  'E.Piano': ROLAND_FP30X_TONES.filter((t) => t.category === 'E.Piano'),
  Organ: ROLAND_FP30X_TONES.filter((t) => t.category === 'Organ'),
  Strings: ROLAND_FP30X_TONES.filter((t) => t.category === 'Strings'),
  Pad: ROLAND_FP30X_TONES.filter((t) => t.category === 'Pad'),
  Synth: ROLAND_FP30X_TONES.filter((t) => t.category === 'Synth'),
  Other: ROLAND_FP30X_TONES.filter((t) => t.category === 'Other'),
  Drums: ROLAND_FP30X_TONES.filter((t) => t.category === 'Drums'),
  GM2: ROLAND_FP30X_TONES.filter((t) => t.category === 'GM2'),
};

export function getRolandTonesByCategory(
  category: RolandToneCategory
): readonly RolandTonePreset[] {
  return TONES_BY_CATEGORY[category];
}

export function toneUsesBankProgram(tone: RolandTonePreset): boolean {
  return tone.category === 'GM2' || tone.category === 'Drums';
}

export function getRolandToneDt1Encoding(tone: RolandTonePreset): {
  categoryIndex: number;
  toneIndex: number;
} {
  const categoryIndex = ROLAND_TONE_CATEGORIES.indexOf(tone.category);
  const tonesInCategory = TONES_BY_CATEGORY[tone.category];
  const foundIndex = tonesInCategory.findIndex((item) => item.id === tone.id);
  return {
    categoryIndex: categoryIndex >= 0 ? categoryIndex : 0,
    toneIndex: foundIndex >= 0 ? foundIndex : 0,
  };
}

export function findRolandToneByDt1(
  categoryIndex: number,
  toneIndex: number
): RolandTonePreset | undefined {
  if (categoryIndex < 0 || categoryIndex >= ROLAND_TONE_CATEGORIES.length) {
    return undefined;
  }
  const category = ROLAND_TONE_CATEGORIES[categoryIndex];
  const tones = TONES_BY_CATEGORY[category];
  if (toneIndex < 0 || toneIndex >= tones.length) {
    return undefined;
  }
  return tones[toneIndex];
}

export interface TuningPreset {
  hz: number;
  label: string;
  msb: number;
  lsb: number;
}

export const FP30X_TUNING_PRESETS: readonly TuningPreset[] = [
  { hz: 438, label: '438 Hz', msb: 0x3a, lsb: 0x7a },
  { hz: 439, label: '439 Hz', msb: 0x3d, lsb: 0x3d },
  { hz: 440, label: '440 Hz (Estándar)', msb: 0x40, lsb: 0x00 },
  { hz: 441, label: '441 Hz', msb: 0x42, lsb: 0x42 },
  { hz: 442, label: '442 Hz', msb: 0x45, lsb: 0x03 },
  { hz: 443, label: '443 Hz', msb: 0x47, lsb: 0x44 },
  { hz: 444, label: '444 Hz', msb: 0x4a, lsb: 0x03 },
  { hz: 445, label: '445 Hz', msb: 0x4c, lsb: 0x43 },
];

export function findMatchingRolandTone(
  lsb: number,
  pc: number,
  msb = 0
): RolandTonePreset | undefined {
  return (
    ROLAND_FP30X_TONES.find(
      (tone) => tone.msb === msb && tone.lsb === lsb && tone.pc === pc
    ) ?? ROLAND_FP30X_TONES.find((tone) => tone.lsb === lsb && tone.pc === pc)
  );
}

export interface RolandSoundPresetLayer {
  keyboardMode: 0 | 1 | 2 | 3;
  splitLeftToneId?: string;
  splitPoint?: number;
  splitBalance?: number;
  splitLeftOctaveShift?: number;
  splitRightOctaveShift?: number;
  dualLayerToneId?: string;
  dualBalance?: number;
  dualTone1OctaveShift?: number;
  dualTone2OctaveShift?: number;
  twinMode?: 0 | 1;
}

export interface RolandSoundPreset {
  id: string;
  name: string;
  toneId: string;
  ccValues: Record<number, number>;
  tuningHz: number;
  transposeSemitones: number;
  layer?: RolandSoundPresetLayer;
}

export const FAVORITE_TONES_STORAGE_KEY = 'metronomo:midi-favorite-tones:v1';
export const SOUND_PRESETS_STORAGE_KEY = 'metronomo:midi-sound-presets:v1';

function getSafeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readStoredFavoriteToneIds(
  storage: Pick<Storage, 'getItem'> | null = getSafeStorage()
): string[] {
  if (!storage) return [...ROLAND_FP30X_QUICK_TONE_IDS];
  try {
    const raw = storage.getItem(FAVORITE_TONES_STORAGE_KEY);
    if (!raw) return [...ROLAND_FP30X_QUICK_TONE_IDS];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...ROLAND_FP30X_QUICK_TONE_IDS];
    const validIds = new Set(ROLAND_FP30X_TONES.map((t) => t.id));
    return parsed.filter((id): id is string => typeof id === 'string' && validIds.has(id));
  } catch {
    return [...ROLAND_FP30X_QUICK_TONE_IDS];
  }
}

export function writeStoredFavoriteToneIds(
  ids: readonly string[],
  storage: Pick<Storage, 'setItem'> | null = getSafeStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(FAVORITE_TONES_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors.
  }
}

export function toggleFavoriteToneId(ids: readonly string[], toneId: string): string[] {
  if (ids.includes(toneId)) {
    return ids.filter((id) => id !== toneId);
  }
  return [...ids, toneId];
}

export function readStoredSoundPresets(
  storage: Pick<Storage, 'getItem'> | null = getSafeStorage()
): RolandSoundPreset[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SOUND_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const validToneIds = new Set(ROLAND_FP30X_TONES.map((t) => t.id));
    return parsed.filter((item): item is RolandSoundPreset => {
      if (typeof item !== 'object' || item === null) return false;
      const r = item as Record<string, unknown>;
      return (
        typeof r.id === 'string' &&
        typeof r.name === 'string' &&
        r.name.trim().length > 0 &&
        typeof r.toneId === 'string' &&
        validToneIds.has(r.toneId) &&
        typeof r.ccValues === 'object' &&
        r.ccValues !== null &&
        typeof r.tuningHz === 'number' &&
        typeof r.transposeSemitones === 'number'
      );
    });
  } catch {
    return [];
  }
}

export function writeStoredSoundPresets(
  presets: readonly RolandSoundPreset[],
  storage: Pick<Storage, 'setItem'> | null = getSafeStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(SOUND_PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage errors.
  }
}
