import { storage } from "./config/storage";
import type { CharacterController } from "../sim/motion";
export const log: string[] = [];
export function record(reason: unknown) {
  log.push(
    String(reason)
      .replace(/https?:\/\/[^ ]+/g, "resource")
      .slice(0, 120),
  );
  if (log.length > 4) log.shift();
}
export function session(key: string, value?: string) {
  try {
    if (value !== undefined) sessionStorage.setItem(key, value);
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
export function restart(p?: CharacterController, reason?: string) {
  if (p) session("resume", JSON.stringify([p.x, p.z, p.facing]));
  if (reason) {
    record(reason);
    if (
      session("retry") === "1" ||
      new URLSearchParams(location.search).has("retry")
    )
      return;
    session("error", reason.slice(0, 120));
    storage("reach-tier", "low");
    if (session("retry", "1") !== "1") {
      location.replace("/?retry=1");
      return;
    }
  }
  location.reload();
}
export function restore(p: CharacterController) {
  const saved = session("resume");
  if (saved)
    try {
      const [x, z, f] = JSON.parse(saved);
      if (
        [x, z, f].every(Number.isFinite) &&
        Math.max(Math.abs(x), Math.abs(z)) < 2048
      ) {
        p.x = x;
        p.z = z;
        p.y = p.ground(x, z);
        p.facing = p.heading = f;
      }
    } catch {}
}
export function lifecycle(set: (hidden: boolean) => void) {
  const pause = () => set(true),
    resume = () => set(document.hidden);
  document.addEventListener("visibilitychange", resume);
  document.addEventListener("freeze", pause);
  document.addEventListener("resume", resume);
  window.addEventListener("pagehide", pause);
  window.addEventListener("pageshow", resume);
  window.addEventListener("orientationchange", () =>
    setTimeout(() => window.dispatchEvent(new Event("resize")), 160),
  );
}
