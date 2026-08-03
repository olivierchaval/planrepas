import { useState, useEffect } from 'react';
import { doc, onSnapshot, query, setDoc, where } from 'firebase/firestore';
import { authReady, mealEntriesCol, mealEntryId, whenAuthed } from '@/lib/firebase';
import type { MealEntry, MealStatus, MealSlot } from '@/types';
import { getTwoWeeksRange } from '@/utils/dates';

export function mealKey(date: string, slot: MealSlot, personId: string): string {
  return `${date}|${slot}|${personId}`;
}

export function useMealEntries() {
  const { startDate, endDate } = getTwoWeeksRange();
  const [entries, setEntries] = useState<MealEntry[]>([]);

  useEffect(() => {
    const q = query(
      mealEntriesCol,
      where('date', '>=', startDate),
      where('date', '<=', endDate)
    );

    // Chaque snapshot porte l'intégralité du résultat : on remplace l'état
    // plutôt que de réconcilier événement par événement.
    return whenAuthed(() =>
      onSnapshot(q, (snapshot) => {
        setEntries(
          snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MealEntry, 'id'>) }))
        );
      })
    );
  }, [startDate, endDate]);

  const entriesMap = new Map<string, MealEntry>();
  for (const entry of entries) {
    entriesMap.set(mealKey(entry.date, entry.slot, entry.personId), entry);
  }

  const getStatus = (date: string, slot: MealSlot, personId: string): MealStatus =>
    entriesMap.get(mealKey(date, slot, personId))?.status ?? 'absent';

  const setStatus = async (date: string, slot: MealSlot, personId: string, status: MealStatus) => {
    await authReady;
    await setDoc(doc(mealEntriesCol, mealEntryId(date, slot, personId)), {
      date,
      slot,
      personId,
      status,
      updatedAt: new Date().toISOString(),
    });
  };

  return { entries, entriesMap, getStatus, setStatus };
}
