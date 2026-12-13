import { useEffect } from 'react';

const APP_NAME = 'Event Ticket Booking';

/** Sets the tab title for the current page (the static <title> in index.html stays the fallback). */
export function useDocumentTitle(page: string): void {
  useEffect(() => {
    document.title = `${page} · ${APP_NAME}`;
  }, [page]);
}
