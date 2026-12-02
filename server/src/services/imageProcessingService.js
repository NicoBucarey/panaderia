import { createRequire } from "node:module";
import exifr from "exifr";
import sharp from "sharp";

const require = createRequire(import.meta.url);
const { HeifDecoder } = require("libheif-js/wasm-bundle");
const MAX_INPUT_PIXELS = 50_000_000;
const MAX_OUTPUT_WIDTH = 1600;
const HEIF_BRANDS = new Set([
  "avif",
  "avis",
  "heic",
  "heix",
  "hevc",
  "hevx",
  "heim",
  "heis",
  "hevm",
  "hevs",
  "mif1",
  "msf1",
]);

class InvalidImageError extends Error {
  constructor() {
    super("El archivo no es una imagen válida o no se pudo procesar.");
    this.code = "INVALID_IMAGE";
    this.statusCode = 400;
  }
}

function assertDimensions(width, height) {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width * height > MAX_INPUT_PIXELS
  ) {
    throw new InvalidImageError();
  }
}

function hasHeifSignature(buffer) {
  if (buffer.length < 16 || buffer.toString("ascii", 4, 8) !== "ftyp") {
    return false;
  }

  const boxSize = buffer.readUInt32BE(0);
  const boxEnd = Math.min(boxSize >= 16 ? boxSize : buffer.length, buffer.length);
  const brandCount = Math.floor((boxEnd - 8) / 4);

  for (let index = 0; index < brandCount; index += 1) {
    const offset = 8 + index * 4;
    if (HEIF_BRANDS.has(buffer.toString("ascii", offset, offset + 4))) {
      return true;
    }
  }

  return false;
}

function displayHeifImage(image, width, height) {
  const data = new Uint8ClampedArray(width * height * 4);

  return new Promise((resolve, reject) => {
    image.display({ data, width, height }, (displayedImage) => {
      if (!displayedImage) {
        reject(new InvalidImageError());
        return;
      }

      resolve(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
    });
  });
}

async function processHeif(buffer) {
  const decoder = new HeifDecoder();

  try {
    const images = decoder.decode(buffer);
    const image = images?.find(
      (candidate) =>
        typeof candidate.is_primary === "function" && candidate.is_primary()
    ) || images?.[0];

    if (!image) {
      throw new InvalidImageError();
    }

    const width = image.get_width();
    const height = image.get_height();
    assertDimensions(width, height);

    const rotation = await exifr.rotation(buffer);
    const data = await displayHeifImage(image, width, height);
    const pipeline = sharp(data, {
      raw: { width, height, channels: 4 },
      limitInputPixels: MAX_INPUT_PIXELS,
    });

    if (rotation?.scaleX === -1) {
      pipeline.flop();
    }
    if (rotation?.scaleY === -1) {
      pipeline.flip();
    }
    if (rotation?.deg) {
      pipeline.rotate(rotation.deg);
    }

    return await pipeline
      .resize({ width: MAX_OUTPUT_WIDTH, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch (error) {
    if (error instanceof InvalidImageError) {
      throw error;
    }

    throw new InvalidImageError();
  } finally {
    decoder.decoder?.delete();
  }
}

async function processSharpImage(buffer, metadata) {
  const format = sharp.format[metadata.format];
  if (!format?.input?.buffer) {
    throw new InvalidImageError();
  }

  assertDimensions(metadata.width, metadata.height);

  try {
    return await sharp(buffer, {
      failOn: "error",
      limitInputPixels: MAX_INPUT_PIXELS,
    })
      .rotate()
      .resize({ width: MAX_OUTPUT_WIDTH, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw new InvalidImageError();
  }
}

export async function processImageBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new InvalidImageError();
  }

  let metadata;
  try {
    metadata = await sharp(buffer, {
      failOn: "error",
      limitInputPixels: MAX_INPUT_PIXELS,
    }).metadata();
  } catch {
    if (hasHeifSignature(buffer)) {
      return processHeif(buffer);
    }

    throw new InvalidImageError();
  }

  if (metadata.format === "heif" && metadata.compression === "hevc") {
    return processHeif(buffer);
  }

  try {
    return await processSharpImage(buffer, metadata);
  } catch (error) {
    if (hasHeifSignature(buffer)) {
      return processHeif(buffer);
    }

    throw error;
  }
}
