"use client";

import { createContext, ReactNode, useContext } from "react";

/** What a renderer calls when its document could not be shown. */
export type ReportLoadError = () => void;

const LoadErrorContext = createContext<ReportLoadError | undefined>(undefined);

/**
 * Hands the "could not be shown" callback of `DocumentViewer` to its
 * renderers. It is `undefined` when the app did not ask for the event. Use the
 * provider directly if you render the PDF renderer yourself.
 */
export function LoadErrorProvider({
  value,
  children,
}: {
  value?: ReportLoadError;
  children?: ReactNode;
}) {
  return (
    <LoadErrorContext.Provider value={value}>
      {children}
    </LoadErrorContext.Provider>
  );
}

export function useLoadError(): ReportLoadError | undefined {
  return useContext(LoadErrorContext);
}
