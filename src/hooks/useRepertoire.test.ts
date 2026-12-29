import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/practiceDb', () => ({
  getActivePracticeUser: () => 'tester',
  setUserSetting: vi.fn().mockResolvedValue(undefined),
}));

import { useRepertoire } from '@/hooks/useRepertoire';

describe('useRepertoire', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('creates, renames, and deletes lists while keeping at least one', () => {
    const { result } = renderHook(() => useRepertoire('tester'));
    const initialListId = result.current.activeRepertoireListId;

    act(() => {
      result.current.handleCreateRepertoireList('Jazz');
    });
    expect(result.current.repertoireLists).toHaveLength(2);
    const jazzId = result.current.activeRepertoireListId;
    expect(jazzId).not.toBe(initialListId);

    act(() => {
      result.current.handleRenameRepertoireList(jazzId, 'Standards');
    });
    expect(result.current.activeRepertoireList?.name).toBe('Standards');

    act(() => {
      result.current.handleDeleteRepertoireList(jazzId);
    });
    expect(result.current.repertoireLists).toHaveLength(1);
    expect(result.current.activeRepertoireListId).toBe(initialListId);

    act(() => {
      result.current.handleDeleteRepertoireList(initialListId);
    });
    expect(result.current.repertoireLists).toHaveLength(1);
  });

  it('adds, toggles done, updates, resets done, and deletes presets', () => {
    const { result } = renderHook(() => useRepertoire('tester'));

    act(() => {
      result.current.addRepertoirePreset({
        id: 'p1',
        name: 'Autumn Leaves',
        topic: 'Autumn Leaves',
        bpm: 132,
        timeSignature: '4/4',
        done: false,
      });
    });
    expect(result.current.activeListItems).toHaveLength(1);
    expect(result.current.nextPendingPreset?.id).toBe('p1');

    act(() => {
      result.current.handleTogglePresetDone('p1');
    });
    expect(result.current.activeListDoneCount).toBe(1);
    expect(result.current.nextPendingPreset).toBeNull();

    act(() => {
      result.current.handleUpdatePreset('p1', {
        name: 'Blue Bossa',
        bpm: 140,
        timeSignature: '4/4',
      });
      result.current.handleResetDoneInActiveList();
    });
    expect(result.current.activeListItems[0]?.name).toBe('Blue Bossa');
    expect(result.current.activeListItems[0]?.bpm).toBe(140);
    expect(result.current.activeListDoneCount).toBe(0);

    act(() => {
      result.current.handleDeleteRepertoirePreset('p1');
    });
    expect(result.current.activeListItems).toHaveLength(0);
  });
});
