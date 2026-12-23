import { useEffect } from "react";

/** Kısayolla açılan pencere adreste kalmasın: sayfa yenilenince yeniden açılmaz. */
export function useDropQuery(active: boolean) {
  useEffect(() => {
    if (active) window.history.replaceState(null, "", window.location.pathname);
  }, [active]);
}
