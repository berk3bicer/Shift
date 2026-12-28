import assert from "node:assert/strict";
import { test } from "node:test";
import { chromeIntent, guideWay } from "@/lib/pwa";

const ios = (rest: string) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${rest}`;
const android = (rest: string) => `Mozilla/5.0 (Linux; Android 16; ${rest}`;

test("ana ekrana ekleme yolu tarayıcıya göre seçilir", () => {
  assert.equal(guideWay(ios("Version/27.2 Mobile/15E148 Safari/604.1"), true), "safari-27");
  assert.equal(guideWay(ios("Version/26.1 Mobile/15E148 Safari/604.1"), true), "safari-26");
  assert.equal(guideWay(ios("Version/18.6 Mobile/15E148 Safari/604.1"), true), "safari");
  assert.equal(guideWay(ios("CriOS/143.0 Mobile/15E148 Safari/604.1"), true), "ios-browser");
  assert.equal(guideWay(ios("Mobile/15E148 Instagram 400.0"), true), "ios-app");
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15";
  assert.equal(guideWay(mac, false), null); // bilgisayar
  assert.equal(guideWay(mac, true), "safari-27"); // iPad
  assert.equal(guideWay(android("Pixel 10) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36"), true), null); // pencereyi Chrome kendisi verir
  assert.equal(guideWay(android("Pixel 10; wv) AppleWebKit/537.36 Version/4.0 Chrome/143.0 Mobile Safari/537.36"), true), "android-app");
  assert.equal(guideWay("Mozilla/5.0 (Android 16; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0", true), "firefox");
  assert.equal(chromeIntent("https://app.ornek.test/today?a=1"), "intent://app.ornek.test/today?a=1#Intent;scheme=https;package=com.android.chrome;end");
});
