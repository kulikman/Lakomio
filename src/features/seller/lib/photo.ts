import sharp from "sharp";
export async function normalizePhoto(file: File) {
  if (
    !file.size ||
    file.size > 5242880 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw new Error("format");
  const image = sharp(Buffer.from(await file.arrayBuffer()), {
    limitInputPixels: 32000000,
    failOn: "warning",
  });
  const meta = await image.metadata();
  if (
    !["jpeg", "png", "webp"].includes(meta.format) ||
    file.type !== "image/" + meta.format ||
    (meta.pages ?? 1) > 1
  )
    throw new Error("format");
  const result = await image
    .rotate()
    .resize(1800, 1800, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 86 })
    .toBuffer();
  if (result.length > 5242880) throw new Error("size");
  return result;
}
