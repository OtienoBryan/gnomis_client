import jsPDF from 'jspdf';

// Draws /logo.jpg at the top-left of the page. Returns the x position where the title should start.
// If the logo can't be loaded, the PDF is still produced without it.
export const loadLogo = (): Promise<HTMLImageElement | null> =>
  new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = '/logo.jpg';
  });

export const drawLogo = (doc: jsPDF, img: HTMLImageElement | null, x = 14, y = 8, height = 16): number => {
  if (!img || !img.naturalHeight) return x;
  const width = (img.naturalWidth / img.naturalHeight) * height;
  try {
    doc.addImage(img, 'JPEG', x, y, width, height);
  } catch {
    return x;
  }
  return x + width + 4;
};
