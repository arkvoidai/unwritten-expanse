// Yield without nesting a chain of clamped setTimeout callbacks.
export function slicer(ms = 12) {
  let start = performance.now();
  return async function checkpoint() {
    if (performance.now() - start < ms) return;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    start = performance.now();
  };
}
