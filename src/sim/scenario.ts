import { CharacterController, Intent } from "./motion";
export function trace(
  p: CharacterController,
  ticks: number,
  script: (i: Intent, t: number) => void,
) {
  const i = new Intent();
  return Array.from({ length: ticks }, (_, t) => {
    script(i, t);
    p.step(i);
    const { x, y, z, state, speed, facing, jumped } = p;
    return { x, y, z, state, speed, facing, jumped };
  });
}
