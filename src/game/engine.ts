// Explicit registrations used by the Reach. Importing Babylon's root also
// registers unused GUI, XR, node materials, physics and postprocessing.
import "@babylonjs/core/Animations/animatable";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import "@babylonjs/core/Rendering/depthRendererSceneComponent";
import "@babylonjs/core/Meshes/instancedMesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import "@babylonjs/core/Particles/particleSystemComponent";
import "@babylonjs/core/Engines/Extensions/engine.rawTexture";
import "@babylonjs/core/Engines/Extensions/engine.dynamicTexture";
// Bundle first-draw GLSL with the renderer to avoid serial shader requests.
import "@babylonjs/core/Shaders/shadowMap.fragment";
import "@babylonjs/core/Shaders/shadowMap.vertex";
import "@babylonjs/core/Shaders/depthBoxBlur.fragment";
import "@babylonjs/core/Shaders/ShadersInclude/shadowMapFragmentSoftTransparentShadow";
import "@babylonjs/core/Shaders/particles.vertex";
import "@babylonjs/core/Shaders/particles.fragment";
import "@babylonjs/core/Shaders/depth.vertex";
import "@babylonjs/core/Shaders/depth.fragment";
export { Engine } from "@babylonjs/core/Engines/engine";
export { WebGPUEngine } from "@babylonjs/core/Engines/webgpuEngine";
export { NullEngine } from "@babylonjs/core/Engines/nullEngine";
export { Scene } from "@babylonjs/core/scene";
export { SceneInstrumentation } from "@babylonjs/core/Instrumentation/sceneInstrumentation";
export { ShaderStore } from "@babylonjs/core/Engines/shaderStore";
export {
  Vector2,
  Vector3,
  Vector4,
  Matrix,
  Quaternion,
} from "@babylonjs/core/Maths/math.vector";
export { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
export { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
export { Mesh } from "@babylonjs/core/Meshes/mesh";
export { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
export { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
export { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
export { TransformNode } from "@babylonjs/core/Meshes/transformNode";
export { Material } from "@babylonjs/core/Materials/material";
export { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
export { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
export { Texture } from "@babylonjs/core/Materials/Textures/texture";
export { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
export { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
export { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
export { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
export { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
export { CascadedShadowGenerator } from "@babylonjs/core/Lights/Shadows/cascadedShadowGenerator";
export { LoadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader";
export { MeshoptCompression } from "@babylonjs/core/Meshes/Compression/meshoptCompression";
export { KhronosTextureContainer2 } from "@babylonjs/core/Misc/khronosTextureContainer2";
export { Animation } from "@babylonjs/core/Animations/animation";
export { Bone } from "@babylonjs/core/Bones/bone";
export { Skeleton } from "@babylonjs/core/Bones/skeleton";
export { BoundingInfo } from "@babylonjs/core/Culling/boundingInfo";
export { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
