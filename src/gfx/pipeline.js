/* ---------------------------------------------------------------
   The picture pipeline (post-processing), drawn every frame:

     pre-pass   normals + depth + motion  ─┬─► ambient occlusion (GTAO) ─► fed into the lighting
                                           ├─► reflections (SSR) on shiny floors and metal
                                           └─► light shafts (god rays) from the sun
     beauty     the lit scene + glow + metal/roughness
     composite  beauty blended with the light shafts, + reflections, + bloom on glowing things
     TRAA       temporal anti-aliasing: smooth edges, and it cleans up the AO noise
     vignette   a soft darkening at the corners, then the colours made ready for the screen

   Quality is adjusted by resolution (see setQuality and gfx/quality.js);
   only the cheapest tier leaves the screen-space reflections out (shiny
   things still mirror the room's own light picture). The colours are
   made ready for the screen here (tone mapping and sRGB, at the end),
   so the renderer itself never needs a screen-sized picture for that.
   Memory: the screen-sized pictures behind these effects take a lot of
   graphics memory (gfx/quality.js adds them up: 90–350 MB on an iPad),
   so the game keeps only one pipeline: going to another place disposes
   it (and that place's sun shadow) and builds that place's own (three.js
   keeps the compiled shaders, so it is quick). Disposing also releases
   the drawing data three.js kept per mesh and pass – it would pile up
   with every visit otherwise.
   --------------------------------------------------------------- */
import { RenderPipeline, UnsignedByteType, HalfFloatType, RGFormat, NeutralToneMapping, SRGBColorSpace } from 'three/webgpu';
import {
  pass, mrt, output, normalView, velocity, emissive, metalness, roughness, vec2, vec4, screenUV,
  builtinAOContext, uniform, color, int, float, directionToColor, colorToDirection, sample, rtt, renderOutput,
} from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { godrays } from 'three/addons/tsl/display/GodraysNode.js';
import { bilateralBlur } from 'three/addons/tsl/display/BilateralBlurNode.js';
import { depthAwareBlend } from 'three/addons/tsl/display/depthAwareBlend.js';
import { release } from './shapes.js';

/**
 * Build the pipeline for a scene. `sun` is the light the shafts come from (it must cast shadows);
 * `look` tunes the place: { rays: colour of the light shafts, shafts: their density (0 = none), bloom: strength,
 * ssr: reflection strength }; `tier` is the quality tier (gfx/quality.js). Whether there are screen-space reflections
 * at all is fixed when the pipeline is built (pipeline.ssr): a tier that chooses differently needs a new pipeline.
 */
export function createPipeline(renderer, scene, camera, sun, look, tier) {
  const pipeline = new RenderPipeline(renderer);

  // pre-pass: view-space normals, depth and per-pixel motion, shared by AO, SSR, the shafts and TRAA. The motion must
  // be called 'velocity' (three.js then works out where skinned shapes were in the last frame) and needs two half
  // floats (4 bytes per pixel: it can be negative). The normals are the pass's main picture, which three.js always
  // makes half floats; they are packed into 0–1 and unpacked when read
  const pre = pass(scene, camera);
  pre.setMRT(mrt({ output: directionToColor(normalView), velocity }));
  const motionPicture = pre.getTexture('velocity');
  motionPicture.type = HalfFloatType;
  motionPicture.format = RGFormat;
  pre.transparent = false;          // see-through glows (holograms, dust) would blend into the normals: leave them out
  const packed = pre.getTextureNode();
  const normals = sample(at => colorToDirection(packed.sample(at)));
  const depth = pre.getTextureNode('depth');
  const motion = pre.getTextureNode('velocity');

  // beauty pass: the lit scene, plus what glows and how metallic/rough each pixel is
  const beauty = pass(scene, camera);
  beauty.setMRT(mrt({ output, emissive: vec4(emissive, output.a), metalrough: vec2(metalness, roughness) }));
  const metalRoughPicture = beauty.getTexture('metalrough');
  metalRoughPicture.type = UnsignedByteType;           // two small numbers per pixel: two bytes are enough
  metalRoughPicture.format = RGFormat;
  const sceneColor = beauty.getTextureNode('output');
  const metalRough = beauty.getTextureNode('metalrough');

  // ambient occlusion darkens creases and contact points through the lights' ambient term
  // (distances below are in game units, 1 = 10 cm: a room is ~30 units across)
  const occlusion = ao(depth, normals, camera);
  occlusion.radius.value = 1.2;
  beauty.contextNode = builtinAOContext(occlusion.getTextureNode().sample(screenUV).r);

  const reflections = tier.ssr ? ssr(sceneColor, depth, normals, { metalnessNode: metalRough.r, roughnessNode: metalRough.g }) : null;
  if (reflections) {
    reflections.intensity.value = look.ssr;
    reflections.maxDistance.value = 14;
    reflections.thickness.value = 0.4;
  }

  const glow = bloom(beauty.getTextureNode('emissive'), look.bloom, 0.5);

  // light shafts (only where a place has them: shafts > 0) are blended onto the plain scene image (the blend samples
  // it), then reflections and glow are added
  const shafts = look.shafts > 0 ? godrays(depth, camera, sun) : null;
  let lit = sceneColor, blur = null;
  if (shafts) {
    shafts.density.value = look.shafts;
    shafts.maxDensity.value = 0.75;
    shafts.distanceAttenuation.value = 0.6;
    blur = bilateralBlur(shafts.getTextureNode());
    lit = depthAwareBlend(sceneColor, blur.getTextureNode(), depth, camera, {
      blendColor: uniform(color(look.rays)), edgeRadius: uniform(int(2)), edgeStrength: uniform(float(2)),
    });
  }
  if (reflections) lit = lit.add(reflections.rgb);
  // the finished scene image TRAA smooths over time: a picture of its own, without the depth buffer a picture gets by
  // default (it is one flat image, nothing to sort by depth)
  const composite = rtt(lit.add(glow), null, null, { depthBuffer: false });
  const smooth = traa(composite, depth, motion, camera);
  const vignette = float(1).sub(screenUV.distance(vec2(0.5)).smoothstep(0.45, 0.85).mul(0.35));
  pipeline.outputColorTransform = false;
  pipeline.outputNode = renderOutput(smooth.mul(vignette), NeutralToneMapping, SRGBColorSpace);

  /**
   * Follow a quality tier (gfx/quality.js): the effects' resolution and the size of the sun's shadow picture. The
   * screen's own resolution is set by the caller.
   */
  function setQuality({ effects, shadow }) {
    occlusion.resolutionScale = effects;
    if (reflections) reflections.resolutionScale = effects;
    if (shafts) shafts.resolutionScale = effects;
    sun.shadow.mapSize.set(shadow, shadow);
    sun.shadow.needsUpdate = true;                    // drawn fresh: maybe a new size, or this pipeline's first frame
  }
  setQuality(tier);

  return /** @satisfies {Sealed} */ ({
    render: () => pipeline.render(),
    ssr: tier.ssr,
    setQuality,
    /**
     * Free every picture and shader material this pipeline made (before another place builds its own), the place's
     * sun shadow picture (made again when the place is drawn again), and what the renderer kept for drawing the
     * scene's things through this pipeline's passes (see release in gfx/shapes.js).
     */
    dispose() {
      for (const node of [pre, beauty, occlusion, reflections, glow, shafts, blur, composite, smooth]) node?.dispose();
      pipeline.dispose();
      sun.shadow.map?.dispose();
      release(scene);
    },
  });
}
