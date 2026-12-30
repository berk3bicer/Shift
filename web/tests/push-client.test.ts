import assert from "node:assert/strict";
import { test } from "node:test";
import { disablePush, pushState, syncPush } from "@/lib/push-client";

const SAVED = "shiftle.push.adres";
const SNOOZE = "shiftle.push.sonra";

// Tarayıcının küçük bir taklidi: cihazda abonelik var, sunucunun cevabını test verir.
function browser(answer: () => Response, saved: string | null) {
  const store = new Map<string, string>([[SNOOZE, "1"]]);
  if (saved) store.set(SAVED, saved);
  let sub: object | null = {
    endpoint: "https://push.test/a",
    toJSON: () => ({ keys: { p256dh: "k", auth: "a" } }),
    unsubscribe: async () => { sub = null; return true; },
  };
  const reg = { pushManager: { getSubscription: async () => sub } };
  const set = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  set("window", { PushManager: {}, Notification: {} });
  set("Notification", { permission: "granted" });
  set("navigator", { serviceWorker: { getRegistration: async () => reg } });
  set("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
  set("fetch", async () => answer());
  return { store, sub: () => sub };
}

test("push: sunucu rıza isteyip reddederse zil açık demez, kart yeniden çıkabilir", async () => {
  const b = browser(() => Response.json({}, { status: 400 }), "https://push.test/a");
  assert.equal(await syncPush(), "available");
  assert.equal(pushState(), "available");
  assert.equal(b.sub(), null);
  assert.equal(b.store.has(SAVED), false);
  assert.equal(b.store.has(SNOOZE), false);
});

test("push: bağlantı yoksa ya da sunucu hata verirse açık bildirim bozulmaz", async () => {
  for (const answer of [() => { throw new TypeError("ağ yok"); }, () => new Response(null, { status: 500 }), () => new Response(null, { status: 401 })]) {
    const b = browser(answer, "https://push.test/a");
    assert.equal(await syncPush(), "subscribed");
    assert.notEqual(b.sub(), null);
    assert.equal(b.store.has(SAVED), true);
  }
});

test("push: sunucu kabul ederse açık kalır", async () => {
  const b = browser(() => Response.json({ isNew: false }), "https://push.test/a");
  assert.equal(await syncPush(), "subscribed");
  assert.equal(b.store.get(SAVED), "https://push.test/a");
});

test("push: rıza geri alma sunucuya ulaşmazsa hata verir, cihaz açık kalır; yalnız cihaz kapatma yine kapatır", async () => {
  for (const answer of [() => { throw new TypeError("ağ yok"); }, () => new Response(null, { status: 500 })]) {
    const b = browser(answer, "https://push.test/a");
    await assert.rejects(disablePush(true));
    assert.notEqual(b.sub(), null);
    assert.equal(b.store.has(SAVED), true);
    assert.equal(await disablePush(false), "available");
    assert.equal(b.sub(), null);
    assert.equal(b.store.has(SAVED), false);
  }
});
