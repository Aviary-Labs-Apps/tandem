import React, { createContext, useContext, useMemo } from 'react';
import {
  MatchTemplatesState,
  useMatchTemplates,
} from '../hooks/useMatchTemplates';

export type MatchTemplatesActions = Pick<
  MatchTemplatesState,
  | 'handleSaveMatchTemplate'
  | 'handleDeleteMatchTemplate'
  | 'replaceSavedTemplatesState'
>;

const MatchTemplatesContext = createContext<MatchTemplatesState | null>(null);
const MatchTemplatesActionsContext =
  createContext<MatchTemplatesActions | null>(null);

export function MatchTemplatesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const templates = useMatchTemplates();

  const actions = useMemo<MatchTemplatesActions>(
    () => ({
      handleSaveMatchTemplate: templates.handleSaveMatchTemplate,
      handleDeleteMatchTemplate: templates.handleDeleteMatchTemplate,
      replaceSavedTemplatesState: templates.replaceSavedTemplatesState,
    }),
    [
      templates.handleSaveMatchTemplate,
      templates.handleDeleteMatchTemplate,
      templates.replaceSavedTemplatesState,
    ]
  );

  const value = useMemo<MatchTemplatesState>(
    () => templates,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [templates.savedTemplates]
  );

  return (
    <MatchTemplatesActionsContext.Provider value={actions}>
      <MatchTemplatesContext.Provider value={value}>
        {children}
      </MatchTemplatesContext.Provider>
    </MatchTemplatesActionsContext.Provider>
  );
}

export function useMatchTemplatesContext(): MatchTemplatesState {
  const ctx = useContext(MatchTemplatesContext);
  if (!ctx) {
    throw new Error(
      'useMatchTemplatesContext must be used inside a MatchTemplatesProvider'
    );
  }
  return ctx;
}

export function useMatchTemplatesActions(): MatchTemplatesActions {
  const ctx = useContext(MatchTemplatesActionsContext);
  if (!ctx) {
    throw new Error(
      'useMatchTemplatesActions must be used inside a MatchTemplatesProvider'
    );
  }
  return ctx;
}
