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
import { KhronosTextureContainer2 } from "@babylonjs/core";
export function configureKTX() {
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
}
