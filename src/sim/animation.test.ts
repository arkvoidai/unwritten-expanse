import { it, expect } from "vitest";
import { boneName, clipName, Animator, retarget, solve } from "./animation";
it("maps five humanoid naming styles", () => {
  for (const n of [
    "mixamorig:LeftUpLeg",
    "LeftUpperLeg",
    "DEF-thigh.L",
    "UpperLeg_L",
    "thigh_left",
  ])
    expect(boneName(n)).toBe("thighL");
  expect(clipName("Rig|Jump_Loop.002")).toBe("fall");
  expect(clipName("Run Sprint")).toBe("sprint");
});
it("applies a bind correction from T to A", () => {
  const a = Math.PI / 8;
  const q = retarget(
    [0, 0, 0, 1],
    [0, 0, Math.sin(a), Math.cos(a)],
    [0, 0, Math.sin(a), Math.cos(a)],
  );
  expect(q[2]).toBeCloseTo(Math.SQRT1_2);
});
it("normalises interrupted transitions and upper masks", () => {
  const a = new Animator();
  a.play("cast", { layer: "upper", mask: ["armR"] });
  for (const [air, vy] of [
    [true, 7],
    [true, -1],
    [false, 0],
    [true, 7],
  ] as const) {
    a.update(0.05, 4, air, vy, false, 0, 0);
    expect(Object.values(a.weights).reduce((x, y) => x + y)).toBeCloseTo(1);
  }
  expect(a.history).toEqual(["idle", "jump", "fall", "land", "jump"]);
  expect(a.actions.get("upper")?.weight).toBe(1);
});
it("keeps IK finite and resolves target height", () => {
  for (const y of [0, 0.61, 4]) {
    const { hip, knee } = solve(y, 0);
    expect(0.4 * Math.cos(hip) + 0.4 * Math.cos(hip + knee)).toBeCloseTo(
      Math.min(0.8, y),
      3,
    );
  }
});
