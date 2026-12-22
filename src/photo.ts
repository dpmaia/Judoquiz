// Both the profile and class endpoints accept this length, including the data URL prefix.
export const photoLimit = 16_000;

export async function preparePhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw Error('Não foi possível preparar a foto.');

    // Keep the entire image and reduce dimensions only when needed.
    const longestSide = Math.max(image.naturalWidth, image.naturalHeight);
    for (let size = Math.min(320, longestSide); size >= 1; size = Math.floor(size * 0.75)) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * size / longestSide));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * size / longestSide));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.85, 0.7, 0.55]) {
        const webp = canvas.toDataURL('image/webp', quality);
        const result = webp.startsWith('data:image/webp;') ? webp : canvas.toDataURL('image/jpeg', quality);
        if (result.length <= photoLimit && /^data:image\/(webp|jpeg);base64,/.test(result)) return result;
      }
    }
    throw Error('Não foi possível preparar a foto.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
