import { useCallback, useRef, useState } from 'react';
import { Player, SavedMatchTemplate, SessionSettings } from '../types';
import { createId } from '../utils/id';
import { getSavedTemplates, persistSavedTemplates } from '../utils/storage';
import { isSameName } from '../utils/players';
import {
  cloneSettingsForTemplate,
  sanitizePlayersForTemplate,
} from '../utils/templates';

/**
 * Manages reusable match configuration (and optional roster) templates in local storage.
 */
export function useMatchTemplates() {
  const [savedTemplates, setSavedTemplatesState] =
    useState<SavedMatchTemplate[]>(getSavedTemplates);

  const savedTemplatesRef = useRef<SavedMatchTemplate[]>(savedTemplates);
  savedTemplatesRef.current = savedTemplates;

  const replaceSavedTemplatesState = useCallback(
    (next: SavedMatchTemplate[]) => {
      savedTemplatesRef.current = next;
      setSavedTemplatesState(next);
    },
    []
  );

  const handleSaveMatchTemplate = useCallback(
    (params: {
      name: string;
      settings: SessionSettings;
      players?: Player[];
    }): SavedMatchTemplate | null => {
      const cleanName = params.name.trim();
      if (!cleanName) return null;

      const now = Date.now();
      const clonedSettings = cloneSettingsForTemplate(params.settings);
      const sanitizedPlayers =
        params.players && params.players.length > 0
          ? sanitizePlayersForTemplate(
              params.players,
              clonedSettings.partnerFormat
            )
          : undefined;

      const current = savedTemplatesRef.current;
      const existingIdx = current.findIndex((tpl) =>
        isSameName(tpl.name, cleanName)
      );

      let savedEntry: SavedMatchTemplate;
      let nextTemplates: SavedMatchTemplate[];

      if (existingIdx !== -1) {
        const prev = current[existingIdx];
        savedEntry = {
          ...prev,
          name: cleanName,
          title: cleanName,
          settings: clonedSettings,
          players:
            sanitizedPlayers && sanitizedPlayers.length > 0
              ? sanitizedPlayers
              : undefined,
          updatedAt: now,
        };
        nextTemplates = [
          savedEntry,
          ...current.filter((_, idx) => idx !== existingIdx),
        ];
      } else {
        savedEntry = {
          id: createId('tpl'),
          name: cleanName,
          title: cleanName,
          settings: clonedSettings,
          players:
            sanitizedPlayers && sanitizedPlayers.length > 0
              ? sanitizedPlayers
              : undefined,
          createdAt: now,
          updatedAt: now,
        };
        nextTemplates = [savedEntry, ...current];
      }

      savedTemplatesRef.current = nextTemplates;
      setSavedTemplatesState(nextTemplates);
      persistSavedTemplates(nextTemplates);
      return savedEntry;
    },
    []
  );

  const handleDeleteMatchTemplate = useCallback((templateId: string) => {
    const next = savedTemplatesRef.current.filter(
      (tpl) => tpl.id !== templateId
    );
    savedTemplatesRef.current = next;
    setSavedTemplatesState(next);
    persistSavedTemplates(next);
  }, []);

  return {
    savedTemplates,
    replaceSavedTemplatesState,
    handleSaveMatchTemplate,
    handleDeleteMatchTemplate,
  };
}

export type MatchTemplatesState = ReturnType<typeof useMatchTemplates>;
