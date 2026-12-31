import { storage } from "./game/config/storage";
import { record } from "./game/lifecycle";
export async function cacheGame() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const flag = new URLSearchParams(location.search).get("cache");
  if (flag === "off" || flag === "on") storage("reach-cache", flag);
  try {
    if (flag === "off" || storage("reach-cache") === "off") {
      for (const r of await navigator.serviceWorker.getRegistrations())
        if (r.active?.scriptURL === location.origin + "/sw.js")
          await r.unregister();
      for (const key of await caches.keys())
        if (key.startsWith("reach-")) await caches.delete(key);
      return;
    }
    await navigator.serviceWorker.register("/sw.js", {
      updateViaCache: "none",
    });
    const registration = await navigator.serviceWorker.ready;
    registration.active?.postMessage("warm");
  } catch (error) {
    record(error);
  }
}
