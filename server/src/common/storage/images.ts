import sharp from 'sharp';
import { AppException } from '../errors/app.exception';

const PRINT_SIZE = 3000;
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);

/**
 * Checks the actual content, not the file name, and re-encodes it. That drops
 * metadata such as GPS position, and anything hidden in the file.
 */
export async function toSafeWebp(
  data: Buffer,
  maxSize: number,
): Promise<Buffer> {
  try {
    const image = sharp(data, { limitInputPixels: 50_000_000 });
    const { format } = await image.metadata();
    if (!ALLOWED_FORMATS.has(format)) throw new Error('Unsupported format');
    return await image
      .rotate() // applies the orientation stored in the metadata
      .resize(maxSize, maxSize, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();
  } catch {
    throw new AppException('BAD_REQUEST', 'Upload a JPG, PNG or WebP image.');
  }
}

/**
 * Prepares an image for printing: larger and sharper than toSafeWebp(), and
 * SVG is allowed because it is turned into pixels. Null when unusable. What
 * this function made before comes back unchanged, so editing a design many
 * times does not wear out its images.
 */
export async function toPrintImage(data: Buffer): Promise<Buffer | null> {
  try {
    const { format, width, height, exif, xmp } = await sharp(data).metadata();
    const isReady =
      format === 'webp' &&
      Math.max(width, height) <= PRINT_SIZE &&
      !exif &&
      !xmp;
    const prepared = await sharp(data, {
      limitInputPixels: 100_000_000,
      density: 300,
    })
      .rotate()
      .resize(PRINT_SIZE, PRINT_SIZE, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 92 })
      .toBuffer();
    // Decoded above either way, which shows that the image is not damaged
    return isReady ? data : prepared;
  } catch {
    return null;
  }
}
