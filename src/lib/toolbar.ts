export const DEFAULT_TOOLBAR_ORDER = ['install', 'reorder', 'shortcuts', 'settings'] as const;
export type ToolbarButtonId = (typeof DEFAULT_TOOLBAR_ORDER)[number];
