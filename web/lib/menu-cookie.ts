// Sol menünün hali çerezde durur ki sayfa ilk çizimde doğru genişlikte gelsin (sonradan kaymasın).
export const MENU_COOKIE = "shift_menu";
export type MenuState = "open" | "closed" | "auto";

export const readMenu = (value: string | undefined): MenuState => (value === "open" || value === "closed" ? value : "auto");
