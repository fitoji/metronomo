import { useCallback, useState } from 'react';
import { getActivePracticeUser, setUserSetting } from '@/lib/practiceDb';
import {
  readActiveRepertoireListId,
  readDailyGoalMinutes,
  readRepertoireLists,
  writeActiveRepertoireListId,
  writeDailyGoalMinutes,
  writeRepertoireLists,
  type RepertoireList,
  type RepertoirePreset,
} from '@/lib/repertoire';

export function useRepertoire(activeUser: string) {
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<number>(() =>
    readDailyGoalMinutes(getActivePracticeUser())
  );
  const [repertoireLists, setRepertoireLists] = useState<RepertoireList[]>(() =>
    readRepertoireLists(getActivePracticeUser())
  );
  const [activeRepertoireListId, setActiveRepertoireListId] = useState<string>(() => {
    const user = getActivePracticeUser();
    return readActiveRepertoireListId(user, readRepertoireLists(user));
  });

  const syncForUser = useCallback((user: string) => {
    setDailyGoalMinutes(readDailyGoalMinutes(user));
    const nextLists = readRepertoireLists(user);
    setRepertoireLists(nextLists);
    setActiveRepertoireListId(readActiveRepertoireListId(user, nextLists));
  }, []);

  const applyDailyGoalForActiveUser = useCallback((minutes: number) => {
    setDailyGoalMinutes(minutes);
    writeDailyGoalMinutes(getActivePracticeUser(), minutes);
  }, []);

  const handleChangeDailyGoal = useCallback(
    (minutes: number) => {
      setDailyGoalMinutes(minutes);
      writeDailyGoalMinutes(activeUser, minutes);
      void setUserSetting('dailyGoalMinutes', minutes).catch(() => undefined);
    },
    [activeUser]
  );

  const updateActiveListItems = useCallback(
    (updater: (items: RepertoirePreset[]) => RepertoirePreset[]) => {
      setRepertoireLists((prev) => {
        const next = prev.map((list) =>
          list.id === activeRepertoireListId ? { ...list, items: updater(list.items) } : list
        );
        writeRepertoireLists(activeUser, next);
        return next;
      });
    },
    [activeRepertoireListId, activeUser]
  );

  const handleSelectRepertoireList = useCallback(
    (listId: string) => {
      setActiveRepertoireListId(listId);
      writeActiveRepertoireListId(activeUser, listId);
    },
    [activeUser]
  );

  const handleCreateRepertoireList = useCallback(
    (name: string) => {
      const newList: RepertoireList = {
        id: `list-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        items: [],
      };
      setRepertoireLists((prev) => {
        const next = [...prev, newList];
        writeRepertoireLists(activeUser, next);
        return next;
      });
      setActiveRepertoireListId(newList.id);
      writeActiveRepertoireListId(activeUser, newList.id);
    },
    [activeUser]
  );

  const handleRenameRepertoireList = useCallback(
    (listId: string, name: string) => {
      setRepertoireLists((prev) => {
        const next = prev.map((list) => (list.id === listId ? { ...list, name } : list));
        writeRepertoireLists(activeUser, next);
        return next;
      });
    },
    [activeUser]
  );

  const handleDeleteRepertoireList = useCallback(
    (listId: string) => {
      setRepertoireLists((prev) => {
        if (prev.length <= 1) return prev;
        const next = prev.filter((list) => list.id !== listId);
        writeRepertoireLists(activeUser, next);
        if (activeRepertoireListId === listId && next[0]) {
          setActiveRepertoireListId(next[0].id);
          writeActiveRepertoireListId(activeUser, next[0].id);
        }
        return next;
      });
    },
    [activeRepertoireListId, activeUser]
  );

  const addRepertoirePreset = useCallback(
    (nextItem: RepertoirePreset) => {
      updateActiveListItems((items) => [nextItem, ...items]);
    },
    [updateActiveListItems]
  );

  const handleTogglePresetDone = useCallback(
    (id: string) => {
      updateActiveListItems((items) =>
        items.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
      );
    },
    [updateActiveListItems]
  );

  const handleUpdatePreset = useCallback(
    (id: string, patch: Pick<RepertoirePreset, 'name' | 'bpm' | 'timeSignature'>) => {
      updateActiveListItems((items) =>
        items.map((item) =>
          item.id === id
            ? { ...item, ...patch, topic: item.topic === item.name ? patch.name : item.topic }
            : item
        )
      );
    },
    [updateActiveListItems]
  );

  const handleDeleteRepertoirePreset = useCallback(
    (id: string) => {
      updateActiveListItems((items) => items.filter((item) => item.id !== id));
    },
    [updateActiveListItems]
  );

  const handleResetDoneInActiveList = useCallback(() => {
    updateActiveListItems((items) => items.map((item) => ({ ...item, done: false })));
  }, [updateActiveListItems]);

  const activeRepertoireList =
    repertoireLists.find((l) => l.id === activeRepertoireListId) ?? repertoireLists[0];
  const activeListItems = activeRepertoireList?.items ?? [];
  const activeListDoneCount = activeListItems.filter((item) => item.done).length;
  const nextPendingPreset = activeListItems.find((item) => !item.done) ?? null;

  return {
    dailyGoalMinutes,
    repertoireLists,
    activeRepertoireListId,
    activeRepertoireList,
    activeListItems,
    activeListDoneCount,
    nextPendingPreset,
    syncForUser,
    applyDailyGoalForActiveUser,
    handleChangeDailyGoal,
    handleSelectRepertoireList,
    handleCreateRepertoireList,
    handleRenameRepertoireList,
    handleDeleteRepertoireList,
    addRepertoirePreset,
    handleTogglePresetDone,
    handleUpdatePreset,
    handleDeleteRepertoirePreset,
    handleResetDoneInActiveList,
  };
}
