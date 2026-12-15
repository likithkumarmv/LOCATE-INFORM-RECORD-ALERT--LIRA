import sharp, { type Sharp } from "sharp";

/** Lift paper shadows by comparing each pixel with its local background. No missing strokes are imputed. */
export async function flattenScanLighting(image: Sharp) {
  const { data, info } = await image.greyscale().resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true })
    .raw().toBuffer({ resolveWithObject: true });
  const raw = { width: info.width, height: info.height, channels: 1 as const };
  const background = await sharp(data, { raw }).blur(Math.max(9, Math.min(26, info.width / 65))).greyscale().raw().toBuffer();
  const restored = Buffer.alloc(data.length);
  for (let index = 0; index < data.length; index++) {
    const difference = background[index]! - data[index]!;
    // Attenuate faint sensor noise. Gain is capped and fixed, independent of OCR output.
    restored[index] = 255 - Math.min(255, Math.max(0, difference - 4) * 9);
  }
  return sharp(restored, { raw }).png().toBuffer();
}
