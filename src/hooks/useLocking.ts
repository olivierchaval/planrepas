import { useState, useEffect } from 'react';
import { deleteDoc, doc, onSnapshot, query, setDoc, where } from 'firebase/firestore';
import { authReady, groceryDoneMarksCol, whenAuthed } from '@/lib/firebase';
import type { MealSlot, GroceryDoneMark } from '@/types';
import { getTwoWeeksRange, parseDate, isMealLocked } from '@/utils/dates';

export function useLocking(lockHoursBefore: number = 24) {
  const { startDate, endDate } = getTwoWeeksRange();
  const [groceryDoneMarks, setGroceryDoneMarks] = useState<GroceryDoneMark[]>([]);

  useEffect(() => {
    const q = query(
      groceryDoneMarksCol,
      where('date', '>=', startDate),
      where('date', '<=', endDate)
    );

    return whenAuthed(() =>
      onSnapshot(q, (snapshot) => {
        setGroceryDoneMarks(
          snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GroceryDoneMark, 'id'>) }))
        );
      })
    );
  }, [startDate, endDate]);

  const doneSet = new Set(groceryDoneMarks.map((m) => m.date));

  const isGroceryDoneForDate = (dateStr: string): boolean => doneSet.has(dateStr);

  const isCellLocked = (dateStr: string, slot: MealSlot): boolean => {
    const date = parseDate(dateStr);
    if (isMealLocked(date, slot, lockHoursBefore)) return true;
    if (doneSet.has(dateStr)) return true;
    for (const markedDate of doneSet) {
      if (markedDate >= dateStr) return true;
    }
    return false;
  };

  // L'id du document est la date : le marqueur est unique par jour par construction.
  const toggleDone = async (dateStr: string) => {
    await authReady;
    const ref = doc(groceryDoneMarksCol, dateStr);
    if (doneSet.has(dateStr)) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, { date: dateStr, markedAt: new Date().toISOString() });
    }
  };

  return { isGroceryDoneForDate, isCellLocked, toggleDone, groceryDoneMarks };
}
