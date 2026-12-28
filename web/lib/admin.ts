import type { AdminHistoryDto, AdminTenantDto } from "./types";

// Yönetim ekranının istemci çağrıları (BFF: /api/yonetim/islem/* → API /api/admin/*).
async function call(path: string, body?: unknown): Promise<Response> {
  const res = await fetch(`/api/yonetim/islem/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.ok) return res;
  const problem = await res.json().catch(() => null);
  throw new Error(res.status === 401 ? "Oturumun kapandı. Sayfayı yenileyip tekrar gir." : (problem?.detail ?? "İşlem tamamlanamadı."));
}

export const getTenantHistory = async (id: string) => (await (await call(`tenants/${id}/history`)).json()) as AdminHistoryDto;
export const addNote = (id: string, text: string, callBackOn: string | null) => call(`tenants/${id}/notes`, { text, callBackOn });
export const setPhone = (id: string, phone: string) => call(`tenants/${id}/phone`, { phone });
export const markHandled = (messageId: string) => call(`messages/${messageId}/handled`, {});
export const addCardCode = (code: string, days: number) => call("card-codes", { code, days });
export const setCardCodeUsed = (id: string, used: boolean) => call(`card-codes/${id}/used`, { used });
export const setCardCodeNote = (id: string, note: string) => call(`card-codes/${id}/note`, { note });
export const deleteCardCode = (id: string) => call(`card-codes/${id}/delete`, {});
export const markCodesSeen = (ids: string[]) => call("card-codes/seen", { ids });
export const setPriceRequestHandled = (id: string, handled: boolean) => call(`price-requests/${id}/handled`, { handled });
export const deletePriceRequest = (id: string) => call(`price-requests/${id}/delete`, {});
export const addDays = (id: string, days: number, note: string) => call(`tenants/${id}/days`, { days, note });
export const markPaid = (id: string, months: number, amount: number, note: string) =>
  call(`tenants/${id}/payment`, { months, amount, note });
export const setSuspended = (id: string, suspended: boolean) =>
  call(`tenants/${id}/${suspended ? "suspend" : "resume"}`, { note: null });

/** Geri alınamaz. API de adı ve işletmenin askıda olduğunu denetler. */
export const deleteTenant = (id: string, name: string) => call(`tenants/${id}/delete`, { name });

export const FREE_DAYS = 30; // tek tıkla verilen ücretsiz süre
export const giveFreeTime = (id: string) => addDays(id, FREE_DAYS, "Ücretsiz süre");
export const freeTimeConfirm = (t: AdminTenantDto) => ({
  title: `${FREE_DAYS} gün ücretsiz verilsin mi?`,
  description: `${t.name}: ${t.status.canWrite ? "kalan sürenin üstüne eklenir" : "süre bugünden başlar"}. Ödeme kaydı oluşmaz.`,
  confirmLabel: `${FREE_DAYS} gün ver`,
});
