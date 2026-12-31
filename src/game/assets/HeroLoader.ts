import jsDecoderModule from "./decoder.worker.ts?worker&url";
import jsMSCTranscoder from "@babylonjs/ktx2decoder/wasm/msc_basis_transcoder.js?url";
import wasmMSCTranscoder from "@babylonjs/ktx2decoder/wasm/msc_basis_transcoder.wasm?url";
import wasmUASTCToASTC from "@babylonjs/ktx2decoder/wasm/uastc_astc.wasm?url";
import wasmUASTCToBC7 from "@babylonjs/ktx2decoder/wasm/uastc_bc7.wasm?url";
import wasmUASTCToR8_UNORM from "@babylonjs/ktx2decoder/wasm/uastc_r8_unorm.wasm?url";
import wasmUASTCToRG8_UNORM from "@babylonjs/ktx2decoder/wasm/uastc_rg8_unorm.wasm?url";
import wasmUASTCToRGBA_SRGB from "@babylonjs/ktx2decoder/wasm/uastc_rgba8_srgb_v2.wasm?url";
import wasmUASTCToRGBA_UNORM from "@babylonjs/ktx2decoder/wasm/uastc_rgba8_unorm_v2.wasm?url";
import wasmZSTDDecoder from "@babylonjs/ktx2decoder/wasm/zstddec.wasm?url";
import {
  Scene,
  LoadAssetContainerAsync,
  RawTexture,
  Texture,
  MeshoptCompression,
  KhronosTextureContainer2,
  TransformNode,
  Quaternion,
  Vector3,
  ShadowGenerator,
  Animation,
} from "@babylonjs/core";
import { Animator, boneName, clipName, State } from "../../sim/animation";
import { validateManifest } from "./manifest";
type Spec = {
  yaw?: number;
  bones?: Record<string, string>;
  clips?: Record<string, State>;
  animations?: string[];
  events?: Record<string, { at: number; name: string }[]>;
  corrections?: Record<string, number[]>;
};
const base = "./assets/characters/";
const cache = new Map<string, Promise<Uint8Array>>();
export class HeroLoader {
  status = "Stand-in";
  bytes = 0;
  progress = 0;
  events = new EventTarget();
  async load(
    scene: Scene,
    shadow: ShadowGenerator,
    parent: TransformNode,
    anim: Animator,
  ) {
    const config = __ASSETS__.includes(base + "characters.json")
      ? ((await fetch(base + "characters.json").then((r) => r.json())) as Spec)
      : {};
    const index = validateManifest(
      await fetch("./assets/manifest.json").then((r) => r.json()),
    );
    const phone = matchMedia("(pointer:coarse)").matches;
    const limit = (phone ? 48 : 96) * 1024 ** 2;
    const read = async (file: string) => {
      const item = index.find((a) => "./" + a.path === base + file);
      if (!item || !file.endsWith(".glb") || item.size + this.bytes > limit)
        throw Error("Missing manifest or over budget");
      const key = item.hash;
      if (!cache.has(key))
        cache.set(
          key,
          (async () => {
            const r = await fetch(base + file, {
              signal: AbortSignal.timeout(30000),
            });
            if (!r.ok) throw Error("Asset unavailable");
            const stream = r.body!.getReader(),
              out = new Uint8Array(item.size);
            let offset = 0;
            for (;;) {
              const { done, value } = await stream.read();
              if (done) break;
              out.set(value, offset);
              offset += value.length;
              this.progress = offset / item.size;
              this.events.dispatchEvent(
                new CustomEvent("progress", {
                  detail: { file, loaded: offset, total: item.size },
                }),
              );
            }
            if (offset !== item.size) throw Error("Incomplete GLB");
            if (crypto.subtle) {
              const hash = Array.from(
                new Uint8Array(await crypto.subtle.digest("SHA-256", out)),
                (b) => b.toString(16).padStart(2, "0"),
              ).join("");
              if (hash !== key) throw Error("Stale GLB");
            }
            return out;
          })().catch((e) => {
            cache.delete(key);
            throw e;
          }),
        );
      const bytes = await cache.get(key)!;
      this.bytes += bytes.length;
      return LoadAssetContainerAsync(bytes, scene, {
        pluginExtension: ".glb",
        pluginOptions: { gltf: { animationStartMode: 0 } },
      });
    };
    await import("@babylonjs/loaders/glTF");
    MeshoptCompression.Configuration.decoder.url = URL.createObjectURL(
      new Blob([(await import("heroMeshopt?raw")).default], {
        type: "text/javascript",
      }),
    );
    const urls = {
      jsDecoderModule,
      jsMSCTranscoder,
      wasmMSCTranscoder,
      wasmUASTCToASTC,
      wasmUASTCToBC7,
      wasmUASTCToR8_UNORM,
      wasmUASTCToRG8_UNORM,
      wasmUASTCToRGBA_SRGB,
      wasmUASTCToRGBA_UNORM,
      wasmZSTDDecoder,
    };
    Object.assign(
      KhronosTextureContainer2.URLConfig,
      Object.fromEntries(
        Object.entries(urls).map(([key, path]) => [
          key,
          new URL(path, document.baseURI).href,
        ]),
      ),
    );
    const caps = scene.getEngine().getCaps();
    const probe = RawTexture.CreateRGBATexture(
      new Uint8Array(64),
      4,
      4,
      scene,
      false,
      false,
      Texture.NEAREST_SAMPLINGMODE,
    );
    const ok = probe.isReady();
    probe.dispose();
    KhronosTextureContainer2.DefaultNumWorkers = phone ? 1 : 2;
    KhronosTextureContainer2.DefaultDecoderOptions.forceRGBA =
      !ok || !(caps.astc || caps.etc2 || caps.s3tc || caps.bptc);
    this.status = "Loading";
    const asset = await Promise.race([
      read("hero.glb"),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(Error("transcode timeout")), 12000),
      ),
    ]).catch(async (e) => {
      if (!__ASSETS__.includes(base + "hero.compat.glb")) throw e;
      this.status = "Compatibility";
      return read("hero.compat.glb");
    });
    const model = asset.meshes[0];
    if (!model || !asset.meshes.some((m) => m.getTotalVertices()))
      throw Error("No geometry");
    const holder = new TransformNode("hero slot", scene);
    model.parent = holder;
    holder.rotation.y = ((config.yaw ?? 180) * Math.PI) / 180;
    const { min, max } = holder.getHierarchyBoundingVectors();
    const scale = 1.75 / (max.y - min.y);
    if (!Number.isFinite(scale) || scale <= 0) throw Error("Degenerate bounds");
    holder.scaling.setAll(scale);
    holder.position.set(
      -(min.x + max.x) * 0.5 * scale,
      -min.y * scale,
      -(min.z + max.z) * 0.5 * scale,
    );
    holder.parent = parent;
    const name = (n: string) => config.bones?.[n] ?? boneName(n);
    const nodes = new Map<string, TransformNode>();
    for (const n of asset.transformNodes) nodes.set(name(n.name), n);
    for (const s of asset.skeletons)
      for (const b of s.bones) {
        const n = b.getTransformNode();
        if (n) nodes.set(name(b.name), n);
      }
    const rot = (n: TransformNode) =>
      n.rotationQuaternion?.clone() ?? Quaternion.FromEulerVector(n.rotation);
    const bind = new Map([...nodes].map(([k, n]) => [k, rot(n)]));
    const hips = nodes.get("hips"),
      origin = hips?.position.clone();
    const leg = (ns: TransformNode[]) =>
      ns
        .filter((n) => /^(shin|foot)L$/.test(name(n.name)))
        .reduce((sum, n) => sum + n.position.length(), 0) || 1;
    type Track = {
      clip: State;
      bone: string;
      curve: Animation;
      start: number;
      end: number;
      inverse: Quaternion;
      ratio: number;
      home: Vector3;
    };
    const tracks: Track[] = [];
    function add(source: typeof asset) {
      const ratio = leg(asset.transformNodes) / leg(source.transformNodes);
      for (const group of source.animationGroups) {
        group.stop();
        const clip = config.clips?.[group.name] ?? clipName(group.name);
        if (!clip) continue;
        for (const t of group.targetedAnimations) {
          const bone = name(t.target.name);
          if (!nodes.has(bone) || !(t.target instanceof TransformNode))
            continue;
          if (
            t.animation.targetProperty !== "rotationQuaternion" &&
            !(bone === "hips" && t.animation.targetProperty === "position")
          )
            continue;
          tracks.push({
            clip,
            bone,
            curve: t.animation.clone(),
            start: group.from,
            end: group.to,
            inverse: rot(t.target).conjugate(),
            ratio,
            home: t.target.position.clone(),
          });
        }
      }
    }
    add(asset);
    for (const path of config.animations ?? []) {
      try {
        const other = await read(path);
        add(other);
        other.dispose();
      } catch {
        this.status = "Missing external clips";
      }
    }
    for (const m of asset.meshes) {
      m.receiveShadows = true;
      if (m.skeleton) {
        const n = m.skeleton.bones.length + 1;
        if (
          n * 4 > caps.maxTextureSize ||
          (!m.skeleton.isUsingTextureForMatrices &&
            n * 4 + 48 > caps.maxVertexUniformVectors)
        )
          m.computeBonesUsingShaders = false;
      }
    }
    asset.addAllToScene();
    shadow.addShadowCaster(model, true);
    this.status +=
      " · " +
      asset.skeletons.reduce((s, k) => s + k.bones.length, 0) +
      " bones";
    const accum = new Map([...bind].map(([k, q]) => [k, q.clone()]));
    const last: Record<string, number> = {};
    const metres = leg(asset.transformNodes) / 0.8;
    const relaxed = new Map<string, Quaternion>();
    for (const side of ["L", "R"]) {
      const direction = nodes.get("forearm" + side)?.position.normalizeToNew();
      if (direction && direction.lengthSquared() > 0.9) {
        const down = new Vector3(side === "L" ? -0.2 : 0.2, -1, 0).normalize();
        relaxed.set(
          "arm" + side,
          Quaternion.FromUnitVectorsToRef(
            direction,
            down,
            Quaternion.Identity(),
          ),
        );
      }
    }
    return (
      pose: Record<string, Quaternion>,
      offsets: typeof pose = {},
      pelvis = 0,
    ) => {
      const total: Record<string, number> = {};
      if (origin && hips) {
        hips.position.copyFrom(origin);
        hips.position.y += pelvis * metres;
      }
      for (const [key, n] of nodes) {
        const rest = bind.get(key)!;

        const q = rest.multiply(pose[key] ?? Quaternion.Identity());

        if (relaxed.has(key)) q.multiplyInPlace(relaxed.get(key)!);
        n.rotationQuaternion = q;
      }
      for (const pass of ["base", "upper", "additive"]) {
        for (const t of tracks) {
          const { clip, bone, curve, start, end } = t;
          const loop = ["walk", "run", "sprint"].includes(clip);
          const time = loop
            ? anim.phase % 1
            : (anim.clock * curve.framePerSecond) / Math.max(1, end - start);
          let w = anim.weights[clip],
            phase = ["idle", "fall", "swim"].includes(clip)
              ? time % 1
              : Math.min(1, time);
          let kind = "base";
          for (const [layer, a] of anim.actions)
            if (
              layer !== "base" &&
              a.state === clip &&
              (a.mask?.includes(bone) ?? !/^thigh|shin|foot|hips/.test(bone))
            ) {
              w = a.weight;
              phase = clamp01(a.time / a.duration);
              kind = layer;
            }
          if (!w || pass !== kind) continue;
          const value = curve.evaluate(start + (end - start) * phase);
          if (value instanceof Vector3 && hips) {
            hips.position.y += (value.y - t.home.y) * t.ratio * w;
            continue;
          }
          if (!(value instanceof Quaternion)) continue;
          const node = nodes.get(bone)!,
            q = node.rotationQuaternion!;
          const delta = t.inverse.multiply(value);
          if (pass === "additive")
            q.multiplyInPlace(
              Quaternion.Slerp(Quaternion.Identity(), delta, w),
            );
          else {
            if (pass === "upper") {
              Quaternion.SlerpToRef(q, bind.get(bone)!.multiply(delta), w, q);
              continue;
            }
            const mix = accum.get(bone)!;
            total[bone] = (total[bone] ?? 0) + w;
            Quaternion.SlerpToRef(
              mix,
              bind.get(bone)!.multiply(delta),
              w / total[bone],
              mix,
            );
          }
        }
        if (pass === "base")
          for (const [key, n] of nodes) {
            if (total[key] && offsets[key])
              accum.get(key)!.multiplyInPlace(offsets[key]);
            if (total[key])
              Quaternion.SlerpToRef(
                n.rotationQuaternion!,
                accum.get(key)!,
                clamp01(total[key]),
                n.rotationQuaternion!,
              );
          }
      }
      for (const [key, c] of Object.entries(config.corrections ?? {}))
        nodes
          .get(key)
          ?.rotationQuaternion?.multiplyInPlace(
            Quaternion.FromEulerAngles(c[0], c[1], c[2]),
          );
      for (const [key, list] of Object.entries(config.events ?? {})) {
        const action = [...anim.actions.values()].find((a) => a.state === key);
        if (!action && !(anim.weights[key] > 0.05)) {
          last[key] = -1;
          continue;
        }
        const f = action
          ? action.time / action.duration
          : ["walk", "run", "sprint"].includes(key)
            ? anim.phase % 1
            : anim.clock;
        if (f < last[key]) last[key] = -1;
        for (const e of list)
          if ((last[key] ?? -1) < e.at && f >= e.at) anim.emit(e.name);
        last[key] = f;
      }
    };
  }
}
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
