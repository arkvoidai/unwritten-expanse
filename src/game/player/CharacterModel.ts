import {
  Scene,
  MeshBuilder,
  Mesh,
  Vector3,
  StandardMaterial,
  TransformNode,
  Color3,
  ShadowGenerator,
  LoadAssetContainerAsync,
  Skeleton,
  Bone,
  Matrix,
} from "@babylonjs/core";
export async function character(scene: Scene, shadow: ShadowGenerator) {
  const root = new TransformNode("Blank-born", scene);
  const hero = __ASSETS__.find((f) => f.endsWith("/hero.glb"));
  if (hero) {
    await import("@babylonjs/loaders/glTF");
    const asset = await LoadAssetContainerAsync(
      "./assets/characters/hero.glb",
      scene,
    );
    asset.addAllToScene();
    const model = asset.meshes[0];
    model.parent = root;
    const { min, max } = model.getHierarchyBoundingVectors();
    const scale = 1.75 / (max.y - min.y);
    model.scaling.scaleInPlace(scale);
    model.position.y = -min.y * scale;
    for (const mesh of asset.meshes) mesh.receiveShadows = true;
    shadow.addShadowCaster(model, true);
    let playing = "";
    return (speed: number, air: boolean) => {
      const name = air ? "jump" : speed > 3 ? "run" : speed ? "walk" : "idle";
      if (name !== playing) {
        asset.animationGroups.forEach((g) =>
          g.name.toLowerCase() === name ? g.start(name !== "jump") : g.stop(),
        );
        playing = name;
      }
      return root;
    };
  }
  const rig = new Skeleton("traveller", "rig", scene);
  const body = new TransformNode("body", scene);
  body.parent = root;
  const spine = new Bone("spine", rig, null, Matrix.Identity());
  spine.linkTransformNode(body);
  function cloth(color: string) {
    const m = new StandardMaterial(color, scene);
    m.diffuseColor = Color3.FromHexString(color);
    m.specularColor = Color3.Black();
    return m;
  }
  const hair = cloth("#211e20"),
    robe = cloth("#38434b"),
    lining = cloth("#b8afa0"),
    belt = cloth("#533a31"),
    skin = cloth("#c38c6c"),
    silk = cloth("#69777a");
  function place(
    mesh: Mesh,
    m: StandardMaterial,
    y: number,
    x = 0,
    z = 0,
    parent = body,
  ) {
    mesh.parent = parent;
    mesh.position.set(x, y, z);
    mesh.material = m;
    mesh.receiveShadows = true;
    shadow.addShadowCaster(mesh);
    return mesh;
  }
  function oval(
    m: StandardMaterial,
    y: number,
    w: number,
    h: number,
    d: number,
    x = 0,
    z = 0,
    parent = body,
  ) {
    const mesh = place(
      MeshBuilder.CreateSphere("detail", { segments: 10 }, scene),
      m,
      y,
      x,
      z,
      parent,
    );
    mesh.scaling.set(w, h, d);
    return mesh;
  }
  function lathe(m: StandardMaterial, profile: number[][], parent = body) {
    const mesh = place(
      MeshBuilder.CreateLathe(
        "silk",
        {
          shape: profile.map(([y, r]) => new Vector3(r, y, 0)),
          tessellation: 32,
          sideOrientation: Mesh.DOUBLESIDE,
        },
        scene,
      ),
      m,
      0,
      0,
      0,
      parent,
    );
    mesh.scaling.z = 0.74;
    return mesh;
  }
  const coat = lathe(robe, [
    [0.18, 0.335],
    [0.25, 0.33],
    [0.7, 0.235],
    [0.96, 0.17],
    [1.27, 0.235],
    [1.36, 0.19],
    [1.42, 0.08],
  ]);
  const folds = coat.getVerticesData("position")!;
  for (let i = 0; i < folds.length; i += 3) {
    const ripple =
      1 + 0.044 * Math.sin(14 * Math.atan2(folds[i], folds[i + 2]));
    folds[i] *= ripple;
    folds[i + 2] *= ripple;
  }
  coat.setVerticesData("position", folds);
  coat.createNormals(false);
  lathe(silk, [
    [0.205, 0.349],
    [0.225, 0.348],
  ]);
  lathe(belt, [
    [0.92, 0.19],
    [1.02, 0.192],
  ]);
  lathe(lining, [
    [1.35, 0.195],
    [1.43, 0.114],
    [1.45, 0.106],
  ]);
  const firstHeadPart = scene.meshes.length;
  oval(skin, 1.53, 0.25, 0.31, 0.255, 0, 0.015);
  oval(hair, 1.587, 0.276, 0.245, 0.274, 0, -0.02);
  const straw = cloth("#b4996e");
  const hat = lathe(straw, [
    [1.54, 0.43],
    [1.56, 0.425],
    [1.73, 0.083],
    [1.75, 0],
  ]);
  hat.scaling.z = 1;
  lathe(belt, [
    [1.535, 0.432],
    [1.548, 0.431],
  ]).scaling.z = 1;
  for (let i = 1; i <= 7; i++) {
    const y = 1.56 + i * 0.02,
      r = 0.426 - i * 0.0402;
    lathe(straw, [
      [y, r],
      [y + 0.004, r + 0.002],
      [y + 0.006, r - 0.013],
    ]).scaling.z = 1;
  }

  const head = new TransformNode("head", scene);
  head.parent = body;
  for (const mesh of scene.meshes.slice(firstHeadPart)) mesh.parent = head;
  root.metadata = { head };
  oval(hair, 1.37, 0.18, 0.47, 0.125, 0, -0.125).rotation.x = 0.24;
  for (const side of [-1, 1]) {
    const ribbon = oval(silk, 0.74, 0.065, 0.59, 0.038, 0.058 * side, -0.18);
    ribbon.rotation.z = 0.16 * side;
    ribbon.rotation.x = 0.15;
  }
  const limbs = [-1, 1].map((s) => {
    function joint(name: string, x: number, y: number) {
      const pivot = new TransformNode(name, scene);
      pivot.parent = body;
      pivot.position.set(x, y, 0);
      new Bone(name, rig, spine, Matrix.Translation(x, y, 0)).linkTransformNode(
        pivot,
      );
      return pivot;
    }
    const arm = joint("arm", 0.195 * s, 1.31),
      leg = joint("leg", 0.104 * s, 0.77);
    arm.rotation.z = s * 0.145;
    lathe(
      silk,
      [
        [-0.53, 0.126],
        [-0.49, 0.128],
        [-0.22, 0.086],
        [0, 0.103],
        [0.047, 0.087],
        [0.075, 0.05],
        [0.08, 0],
      ],
      arm,
    );
    lathe(
      lining,
      [
        [-0.548, 0.105],
        [-0.53, 0.105],
      ],
      arm,
    );
    oval(skin, -0.585, 0.099, 0.15, 0.11, 0, 0, arm);
    place(
      MeshBuilder.CreateCapsule("leg", { height: 0.72, radius: 0.078 }, scene),
      hair,
      -0.36,
      0,
      0,
      leg,
    );
    oval(hair, -0.702, 0.154, 0.135, 0.265, 0, 0.04, leg);
    return { s, arm, leg };
  });
  let t = 0;
  const dryColor = robe.diffuseColor.clone();
  return (speed: number, air: boolean, dt: number, immersion = 0, wet = 0) => {
    dryColor.scaleToRef(1 - 0.32 * wet, robe.diffuseColor);
    body.rotation.x = immersion * 0.27;
    t += dt * (speed ? 6 + speed * 0.97 : 2);
    const swing = air ? 0.48 : Math.sin(t) * Math.min(0.74, speed * 0.14);
    body.position.y = 0.007 * Math.sin(t);
    coat.scaling.z = 0.74 + Math.abs(swing) * 0.53;
    for (const { s, arm, leg } of limbs) {
      arm.rotation.x =
        immersion * (0.68 + 0.33 * Math.cos(t)) +
        0.096 +
        s * (swing * 0.82 + 0.045 * Math.cos(t));
      leg.rotation.x = -s * swing;
    }
    return root;
  };
}
