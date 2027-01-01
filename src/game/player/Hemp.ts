import { local } from "../lighting/Lighting";
import { CustomMaterial } from "@babylonjs/materials/custom/customMaterial";
import {
  Scene,
  Mesh,
  Skeleton,
  Bone,
  VertexData,
  Color3,
  Matrix,
  ShadowGenerator,
} from "@babylonjs/core";
import { clamp } from "../../sim/height";
export function hemp(scene: Scene, shadow: ShadowGenerator) {
  const rig = new Skeleton("Blank-born", "hemp", scene),
    bones: Record<string, Bone> = {},
    index: Record<string, number> = {};
  function joint(name: string, parent: string, x: number, y: number, z = 0) {
    index[name] = rig.bones.length;
    bones[name] = new Bone(
      name,
      rig,
      bones[parent] ?? null,
      Matrix.Translation(x, y, z),
    );
  }
  joint("hips", "", 0, 0.88);
  joint("spine", "hips", 0, 0.14);
  joint("neck", "spine", 0, 0.38);
  joint("head", "neck", 0, 0.06);
  joint("tie", "head", 0, 0.14, -0.12);
  joint("hem", "hips", 0, -0.17, -0.14);
  for (const s of [-1, 1]) {
    const side = s < 0 ? "L" : "R";
    joint("thigh" + side, "hips", s * 0.101, 0);
    joint("shin" + side, "thigh" + side, 0, -0.4);
    joint("foot" + side, "shin" + side, 0, -0.4);
    joint("arm" + side, "spine", s * 0.212, 0.305);
    joint("forearm" + side, "arm" + side, s * 0.06, -0.27);
    joint("hand" + side, "forearm" + side, s * 0.04, -0.25);
    joint("sleeve" + side, "forearm" + side, 0, -0.08);
    joint("eye" + side, "head", s * 0.047, 0.085, 0.119);
  }
  const mat = new CustomMaterial("Undyed hemp", scene);
  mat
    .AddUniform("mapOrigin", "vec3", scene.activeCamera!.position)
    .Fragment_Custom_Diffuse("\n#define REACH_RELATIVE\n")
    .Fragment_Before_Fog(local(mat, true));
  mat.backFaceCulling = false;
  mat.specularColor.set(0.035, 0.032, 0.03);
  function build(n: number) {
    const mesh = new Mesh("Travelling robe " + n, scene);
    const positions: number[] = [],
      colors: number[] = [],
      indices: number[] = [],
      matricesIndices: number[] = [],
      matricesWeights: number[] = [],
      normals: number[] = [];
    type Row = [number, number, number, number?, number?];
    type Skin = (x: number, y: number, z: number) => [string, string, number];
    function rings(
      name: string,
      color: string,
      rows: Row[],
      skin?: Skin,
      pleat = 0,
    ) {
      const c = Color3.FromHexString(color);
      for (const [i, [y, w, d, cx = 0, cz = 0]] of rows.entries()) {
        for (let j = 0; j < n; j++) {
          const a = (j * 2 * Math.PI) / n,
            f = 1 + pleat * (Math.cos(10 * a) + 0.56 * Math.sin(6 * a));
          const x = cx + w * f * Math.sin(a),
            z = cz + d * f * Math.cos(a),
            k = positions.length / 3;
          positions.push(x, y, z);
          const shade =
            0.93 + 0.065 * Math.sin(13 * a + y * 7) + 0.03 * Math.cos(a * 7);
          colors.push(c.r * shade, c.g * shade, c.b * shade, 1);
          const [b1, b2, t] = skin?.(x, y, z) ?? [name, name, 0];
          matricesIndices.push(index[b1], index[b2], 0, 0);
          matricesWeights.push(1 - t, t, 0, 0);
          const l = j === n - 1 ? k - n + 1 : k + 1;
          if (i) indices.push(k - n, k, l, l, l - n, k - n);
        }
      }
    }
    function oval(
      name: string,
      col: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
    ) {
      const rows: Row[] = [];
      for (let i = 0; i <= 8; i++) {
        const t = (i * Math.PI) / 8,
          r = Math.max(0.001, Math.sin(t));
        rows.push([y - h * Math.cos(t), w * r, d * r, x, z]);
      }
      rings(name, col, rows);
    }
    const dark = "#292628",
      trim = "#445552",
      cloth = "#c4b69a",
      skin = "#bc8566";
    const torso: Skin = (_, y) => ["hips", "spine", clamp((y - 0.93) * 5)];
    rings(
      "spine",
      cloth,
      [
        [0.87, 0.196, 0.135],
        [1, 0.171, 0.126],
        [1.09, 0.206, 0.14],
        [1.24, 0.236, 0.157],
        [1.32, 0.254, 0.143],
        [1.36, 0.21, 0.126],
        [1.415, 0.089, 0.093],
      ],
      torso,
      0.025,
    );
    rings("spine", trim, [
      [1.361, 0.204, 0.128],
      [1.423, 0.105, 0.102],
      [1.44, 0.086, 0.085],
    ]);
    rings("hips", "#543c30", [
      [0.884, 0.207, 0.151],
      [0.967, 0.205, 0.15],
      [0.988, 0.187, 0.14],
    ]);
    rings("hips", "#927456", [
      [0.907, 0.209, 0.153],
      [0.923, 0.209, 0.153],
    ]);
    oval("hips", "#483228", 0.17, 0.862, -0.109, 0.071, 0.093, 0.053);
    oval("hips", "#a18a62", 0.17, 0.878, -0.161, 0.014, 0.014, 0.008);
    const drape: Skin = (x, y) => [
      "hips",
      "thigh" + (x < 0 ? "L" : "R"),
      clamp((0.86 - y) * 1.9) * clamp(Math.abs(x) * 19),
    ];
    rings(
      "hips",
      cloth,
      [
        [0.31, 0.304, 0.224],
        [0.34, 0.302, 0.224],
        [0.4, 0.294, 0.212],
        [0.48, 0.277, 0.205],
        [0.57, 0.267, 0.192],
        [0.67, 0.238, 0.175],
        [0.78, 0.225, 0.163],
        [0.91, 0.191, 0.145],
      ],
      drape,
      0.052,
    );
    rings(
      "hips",
      trim,
      [
        [0.302, 0.308, 0.231],
        [0.333, 0.307, 0.23],
      ],
      drape,
      0.052,
    );
    rings(
      "hips",
      "#766349",
      [
        [0.349, 0.309, 0.23],
        [0.356, 0.308, 0.23],
      ],
      drape,
      0.052,
    );
    oval("neck", skin, 0, 1.421, 0, 0.077, 0.11, 0.079);
    rings("head", skin, [
      [1.418, 0.036, 0.04, 0, 0.053],
      [1.452, 0.086, 0.09, 0, 0.038],
      [1.52, 0.114, 0.119, 0, 0.015],
      [1.595, 0.119, 0.118, 0, 0.009],
      [1.65, 0.076, 0.08],
    ]);
    oval("head", dark, 0, 1.578, -0.027, 0.135, 0.129, 0.14);
    oval("head", dark, 0, 1.636, 0.042, 0.117, 0.056, 0.1);
    oval("head", skin, 0, 1.513, 0.129, 0.016, 0.027, 0.017);
    oval("head", dark, 0, 1.696, -0.068, 0.077, 0.055, 0.076);
    rings("head", "#937755", [
      [1.657, 0.068, 0.07, 0, -0.065],
      [1.673, 0.071, 0.067, 0, -0.065],
    ]);
    oval("tie", dark, 0, 1.455, -0.151, 0.063, 0.188, 0.048);
    for (const s of [-1, 1]) {
      const side = s < 0 ? "L" : "R",
        arm = "arm" + side,
        elbow = "forearm" + side,
        thigh = "thigh" + side,
        shin = "shin" + side,
        foot = "foot" + side;
      oval("eye" + side, dark, s * 0.047, 1.546, 0.123, 0.019, 0.006, 0.007);
      oval("head", skin, s * 0.116, 1.518, -0.003, 0.02, 0.037, 0.018);
      oval("head", dark, s * 0.104, 1.555, 0.065, 0.018, 0.075, 0.022);
      const sleeve: Skin = (_, y) =>
        y > 1.02
          ? [arm, elbow, clamp((1.14 - y) * 8)]
          : [elbow, "sleeve" + side, clamp((1.02 - y) * 3)];
      rings(
        arm,
        cloth,
        [
          [0.804, 0.101, 0.118, 0.31 * s],
          [0.863, 0.11, 0.12, 0.306 * s],
          [1, 0.095, 0.101, 0.28 * s],
          [1.078, 0.089, 0.097, 0.269 * s],
          [1.24, 0.089, 0.099, 0.237 * s],
          [1.319, 0.097, 0.099, 0.207 * s],
          [1.361, 0.066, 0.075, 0.195 * s],
          [1.37, 0.021, 0.03, 0.18 * s],
        ],
        sleeve,
        0.022,
      );
      rings(
        elbow,
        trim,
        [
          [0.78, 0.094, 0.109, 0.315 * s],
          [0.835, 0.11, 0.122, 0.309 * s],
        ],
        sleeve,
      );
      oval("hand" + side, skin, 0.318 * s, 0.733, 0.025, 0.042, 0.084, 0.049);
      rings(
        thigh,
        trim,
        [
          [0.095, 0.059, 0.06, s * 0.101],
          [0.24, 0.077, 0.084, s * 0.101],
          [0.438, 0.089, 0.097, s * 0.101],
          [0.48, 0.09, 0.103, s * 0.101],
          [0.545, 0.094, 0.103, s * 0.101],
          [0.855, 0.098, 0.104, s * 0.101],
        ],
        (_, y) => [shin, thigh, clamp((y - 0.41) * 7)],
      );
      oval(foot, dark, s * 0.101, 0.071, 0.045, 0.076, 0.065, 0.143);
      oval(foot, "#615142", s * 0.101, 0.026, 0.045, 0.078, 0.024, 0.145);
      rings(
        "hem",
        trim,
        [
          [0.45, 0.037, 0.01, 0.102 * s, -0.266],
          [0.68, 0.042, 0.016, 0.071 * s, -0.218],
          [0.95, 0.038, 0.014, 0.034 * s, -0.152],
        ],
        (_, y) => ["hips", "hem", clamp((0.92 - y) * 3)],
      );
    }
    VertexData.ComputeNormals(positions, indices, normals);
    const v = new VertexData();
    Object.assign(v, {
      positions,
      normals,
      indices,
      colors,
      matricesIndices,
      matricesWeights,
    });
    v.applyToMesh(mesh);
    mesh.material = mat;
    mesh.skeleton = rig;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    return mesh;
  }
  const mesh = build(32),
    far = build(10);
  mesh.addLODLevel(19, far);
  shadow.addShadowCaster(mesh);
  return { mesh, bones, mat, rig };
}
