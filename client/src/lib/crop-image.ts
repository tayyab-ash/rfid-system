export type CropArea = { x: number; y: number; width: number; height: number };

/** Larger than the API keeps, so nothing is lost before its own resizing. */
const MAX_SIZE = 1200;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('This image could not be read. Choose another one.'));
    image.src = url;
  });
}

/** Cuts a part out of an image. `area` is in pixels of the original. */
export async function cropImage(url: string, area: CropArea): Promise<File> {
  const image = await loadImage(url);
  const scale = Math.min(1, MAX_SIZE / Math.max(area.width, area.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(area.width * scale);
  canvas.height = Math.round(area.height * scale);
  const context = canvas.getContext('2d')!;
  // JPEG has no transparency, and would turn it black
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) throw new Error('This image could not be cropped. Choose another one.');
  return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
}
