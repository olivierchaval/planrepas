import { useState, useEffect } from 'react';
import { onSnapshot, setDoc } from 'firebase/firestore';
import { appConfigDoc, authReady, whenAuthed } from '@/lib/firebase';
import type { AppConfig, Person } from '@/types';
import { DEFAULT_CONFIG } from '@/types';

export function useAppConfig() {
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);

  useEffect(
    () =>
      whenAuthed(() =>
        onSnapshot(appConfigDoc, (snapshot) => {
          // Tant que le document n'existe pas, DEFAULT_CONFIG fait foi.
          if (snapshot.exists()) {
            setConfig({ id: 1, ...(snapshot.data() as Omit<AppConfig, 'id'>) });
          }
        })
      ),
    []
  );

  const updateConfig = async (updates: Partial<Omit<AppConfig, 'id'>>) => {
    // Firestore rejette les valeurs `undefined` : on ne transmet que les clés fournies.
    const payload: Record<string, unknown> = {};
    if (updates.persons !== undefined) payload.persons = updates.persons;
    if (updates.lockHoursBefore !== undefined) payload.lockHoursBefore = updates.lockHoursBefore;

    await authReady;
    await setDoc(appConfigDoc, payload, { merge: true });
  };

  const addPerson = async (name: string, color: string) => {
    const newPerson: Person = {
      id: name.toLowerCase().replace(/\s+/g, '-'),
      name,
      color,
      order: config.persons.length,
    };
    await updateConfig({ persons: [...config.persons, newPerson] });
  };

  const removePerson = async (personId: string) => {
    const persons = config.persons
      .filter((p) => p.id !== personId)
      .map((p, i) => ({ ...p, order: i }));
    await updateConfig({ persons });
  };

  return {
    config,
    persons: config.persons,
    lockHoursBefore: config.lockHoursBefore,
    updateConfig,
    addPerson,
    removePerson,
  };
}
