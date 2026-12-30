"use client";

import { Bloom, EffectComposer, N8AO, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";

/** Only downloaded for the Cinematic setting. */
export default function Effects() {
  return (
    <EffectComposer multisampling={4}>
      <N8AO aoRadius={0.9} distanceFalloff={0.6} intensity={2.2} halfRes quality="medium" color="#120a05" />
      <Bloom mipmapBlur luminanceThreshold={1.15} luminanceSmoothing={0.35} intensity={0.55} radius={0.72} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.28} darkness={0.55} />
      <Noise premultiply opacity={0.16} />
    </EffectComposer>
  );
}
