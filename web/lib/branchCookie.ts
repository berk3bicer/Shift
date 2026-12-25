// Seçili şube cookie adı — hem server (branch.ts) hem client (BranchSwitcher) kullanır.
// next/headers'a bağımlı OLMAYAN nötr modül (client bundle'a sızmasın).
export const BRANCH_COOKIE = "selectedBranchId";
export const BRANCH_COOKIE_MAX_AGE = 31536000; // 1 yıl

// Tarayıcıda şube seçer. Ardından router.refresh() gerekir: server component'ler yeni şubeyle çizilir.
export function rememberBranch(id: string) {
  document.cookie = `${BRANCH_COOKIE}=${id}; path=/; max-age=${BRANCH_COOKIE_MAX_AGE}`;
}
