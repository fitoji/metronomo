import { useCallback, useEffect, useState } from 'react';
import {
  matchStudioPreset,
  normalizeStudioPanels,
  readStoredPianoCollapsed,
  readStoredPianoDockSize,
  readStoredStudioPanels,
  readStoredStudioPreset,
  readStoredWorkspaceMode,
  STUDIO_PRESETS,
  writeStoredPianoCollapsed,
  writeStoredPianoDockSize,
  writeStoredStudioPanels,
  writeStoredStudioPreset,
  writeStoredWorkspaceMode,
  type PianoDockSize,
  type StudioPanelId,
  type StudioPresetId,
  type WorkspaceMode,
} from '@/lib/workspace';

export function useStudioWorkspaceState(isDesktop: boolean) {
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>(readStoredWorkspaceMode);
  const [studioPanels, setStudioPanels] = useState<StudioPanelId[]>(readStoredStudioPanels);
  const [studioPreset, setStudioPreset] = useState<StudioPresetId | null>(readStoredStudioPreset);
  const [pianoDockCollapsed, setPianoDockCollapsed] = useState<boolean>(readStoredPianoCollapsed);
  const [pianoDockSize, setPianoDockSize] = useState<PianoDockSize>(readStoredPianoDockSize);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement)
  );
  const fullscreenSupported =
    typeof document !== 'undefined' &&
    typeof document.documentElement?.requestFullscreen === 'function';

  const handleChangeWorkspaceMode = useCallback((mode: WorkspaceMode) => {
    setWorkspaceMode(mode);
    writeStoredWorkspaceMode(mode);
  }, []);

  const handleSelectStudioPreset = useCallback((presetId: StudioPresetId) => {
    const found = STUDIO_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    const nextPanels = normalizeStudioPanels(found.panels);
    setStudioPanels(nextPanels);
    setStudioPreset(presetId);
    writeStoredStudioPanels(nextPanels);
    writeStoredStudioPreset(presetId);
  }, []);

  const handleToggleStudioPanel = useCallback((panelId: StudioPanelId) => {
    setStudioPanels((prev) => {
      const exists = prev.includes(panelId);
      if (exists && prev.length === 1) return prev;
      const next = normalizeStudioPanels(
        exists ? prev.filter((id) => id !== panelId) : [...prev, panelId]
      );
      const matched = matchStudioPreset(next);
      setStudioPreset(matched);
      writeStoredStudioPanels(next);
      writeStoredStudioPreset(matched);
      return next;
    });
  }, []);

  const handleTogglePianoDockCollapsed = useCallback(() => {
    setPianoDockCollapsed((prev) => {
      const next = !prev;
      writeStoredPianoCollapsed(next);
      return next;
    });
  }, []);

  const handleChangePianoDockSize = useCallback((size: PianoDockSize) => {
    setPianoDockSize(size);
    writeStoredPianoDockSize(size);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!fullscreenSupported) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => undefined);
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  }, [fullscreenSupported]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    const onWorkspaceKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) {
        return;
      }

      if ((event.key === 'l' || event.key === 'L') && isDesktop) {
        event.preventDefault();
        setWorkspaceMode((prev) => {
          const next: WorkspaceMode = prev === 'studio' ? 'free' : 'studio';
          writeStoredWorkspaceMode(next);
          return next;
        });
      } else if ((event.key === 'f' || event.key === 'F') && fullscreenSupported) {
        event.preventDefault();
        handleToggleFullscreen();
      }
    };

    window.addEventListener('keydown', onWorkspaceKeyDown);
    return () => window.removeEventListener('keydown', onWorkspaceKeyDown);
  }, [fullscreenSupported, handleToggleFullscreen, isDesktop]);

  return {
    workspaceMode,
    studioPanels,
    studioPreset,
    pianoDockCollapsed,
    pianoDockSize,
    isFullscreen,
    fullscreenSupported,
    handleChangeWorkspaceMode,
    handleSelectStudioPreset,
    handleToggleStudioPanel,
    handleTogglePianoDockCollapsed,
    handleChangePianoDockSize,
    handleToggleFullscreen,
  };
}
