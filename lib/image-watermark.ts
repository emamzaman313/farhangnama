export type ImageWatermarkStyle = "transparent" | "soft-background";
export type ImageWatermarkPosition =
  | "top-left" | "top-center" | "top-right"
  | "center-left" | "center" | "center-right"
  | "bottom-left" | "bottom-center" | "bottom-right";

export const imageWatermarkPositions: { value: ImageWatermarkPosition; label: string; row: number; column: number }[] = [
  { value: "top-left", label: "بالا چپ", row: 0, column: 0 },
  { value: "top-center", label: "بالا وسط", row: 0, column: 1 },
  { value: "top-right", label: "بالا راست", row: 0, column: 2 },
  { value: "center-left", label: "میانه چپ", row: 1, column: 0 },
  { value: "center", label: "مرکز", row: 1, column: 1 },
  { value: "center-right", label: "میانه راست", row: 1, column: 2 },
  { value: "bottom-left", label: "پایین چپ", row: 2, column: 0 },
  { value: "bottom-center", label: "پایین وسط", row: 2, column: 1 },
  { value: "bottom-right", label: "پایین راست", row: 2, column: 2 },
];

export type ImageWatermarkSettings = {
  style: ImageWatermarkStyle;
  position: ImageWatermarkPosition;
  sizePercent: number;
  qrOpacity: number;
  textOpacity: number;
  backgroundOpacity: number;
  qrColor: string;
  backgroundColor: string;
  textColor: string;
  textOutlineColor: string;
  text?: string;
  textEnabled?: boolean;
};

export type ImageRegionAnalysis = {
  position: ImageWatermarkPosition;
  brightness: number;
  detail: number;
  score: number;
};

export type ImageWatermarkAnalysis = {
  width: number;
  height: number;
  brightness: number;
  detail: number;
  regions: ImageRegionAnalysis[];
  bestPosition: ImageWatermarkPosition;
};

export type ImageWatermarkRecommendation = Omit<ImageWatermarkSettings, "qrColor" | "backgroundColor" | "textColor" | "textOutlineColor"> & {
  position: ImageWatermarkPosition;
  region: ImageRegionAnalysis;
};

export function getWatermarkRect(
  width: number,
  height: number,
  position: ImageWatermarkPosition,
  sizePercent: number,
) {
  const shortSide = Math.min(width, height);
  const size = Math.min(shortSide * sizePercent / 100, width * 0.86, height * 0.86);
  const margin = shortSide * 0.045;
  const { row, column } = imageWatermarkPositions.find((item) => item.value === position) || imageWatermarkPositions[4];
  const x = column === 0 ? margin : column === 1 ? (width - size) / 2 : width - margin - size;
  const y = row === 0 ? margin : row === 1 ? (height - size) / 2 : height - margin - size;
  return { x, y, size };
}

export async function analyzeImageWatermark(file: File): Promise<ImageWatermarkAnalysis> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("تحلیل روشنایی تصویر در این مرورگر ممکن نشد.");
    context.drawImage(bitmap, 0, 0, width, height);
    const image = context.getImageData(0, 0, width, height);
    const overall = measureRegion(image.data, width, height, 0, 0, width, height, Math.max(2, Math.round(Math.min(width, height) / 160)));
    const regions = imageWatermarkPositions.map((item) => {
      const rect = getWatermarkRect(width, height, item.value, 36);
      const measured = measureRegion(image.data, width, height, rect.x, rect.y, rect.size, rect.size, Math.max(1, Math.round(rect.size / 100)));
      const edgePenalty = (item.row !== 1 ? 2 : 0) + (item.column !== 1 ? 2 : 0);
      return { position: item.value, brightness: measured.brightness, detail: measured.detail, score: measured.detail + edgePenalty };
    });
    const bestPosition = regions.reduce((best, region) => region.score < best.score ? region : best, regions[0]).position;
    return { width, height, brightness: overall.brightness, detail: overall.detail, regions, bestPosition };
  } finally {
    bitmap.close();
  }
}

export function recommendImageWatermark(
  analysis: ImageWatermarkAnalysis,
  style: ImageWatermarkStyle,
): ImageWatermarkRecommendation {
  const region = analysis.regions.find((item) => item.position === analysis.bestPosition) || analysis.regions[4];
  const sizePercent = Math.round(Math.min(48, Math.max(34, 34 + region.detail * 0.16)));
  const qrOpacity = style === "soft-background" ? 100 : region.detail < 22 ? 86 : region.detail < 42 ? 94 : 100;
  const backgroundOpacity = region.detail < 24 ? 82 : region.detail < 44 ? 89 : 95;
  const textOpacity = analysis.detail < 22 ? 22 : analysis.detail < 42 ? 18 : 14;
  return {
    style,
    position: analysis.bestPosition,
    sizePercent,
    qrOpacity,
    textOpacity,
    backgroundOpacity,
    region,
  };
}

export function getAdaptiveWatermarkColors(
  analysis: ImageWatermarkAnalysis | null,
  position: ImageWatermarkPosition,
  style: ImageWatermarkStyle,
) {
  const region = analysis?.regions.find((item) => item.position === position);
  const brightness = region?.brightness ?? analysis?.brightness ?? 180;
  const isLight = brightness >= 145;
  return {
    qrColor: isLight ? "#111713" : "#fffdf6",
    backgroundColor: isLight ? "#fffdf6" : "#17231d",
    textColor: (analysis?.brightness ?? 180) >= 145 ? "#17231d" : "#fffdf6",
    textOutlineColor: (analysis?.brightness ?? 180) >= 145 ? "#fffdf6" : "#17231d",
    qrContrast: isLight ? "تیره" : "روشن",
    backgroundTone: style === "soft-background" ? (isLight ? "روشن" : "تیره") : "شفاف",
  };
}

function measureRegion(
  pixels: Uint8ClampedArray,
  imageWidth: number,
  imageHeight: number,
  left: number,
  top: number,
  regionWidth: number,
  regionHeight: number,
  step: number,
) {
  const x0 = Math.max(0, Math.floor(left));
  const y0 = Math.max(0, Math.floor(top));
  const x1 = Math.min(imageWidth, Math.ceil(left + regionWidth));
  const y1 = Math.min(imageHeight, Math.ceil(top + regionHeight));
  let luminanceSum = 0;
  let edgeSum = 0;
  let count = 0;
  let edgeCount = 0;
  const luminanceAt = (x: number, y: number) => {
    const index = (y * imageWidth + x) * 4;
    return 0.2126 * pixels[index] + 0.7152 * pixels[index + 1] + 0.0722 * pixels[index + 2];
  };
  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const luminance = luminanceAt(x, y);
      luminanceSum += luminance;
      count += 1;
      if (x + step < x1) {
        edgeSum += Math.abs(luminance - luminanceAt(x + step, y));
        edgeCount += 1;
      }
      if (y + step < y1) {
        edgeSum += Math.abs(luminance - luminanceAt(x, y + step));
        edgeCount += 1;
      }
    }
  }
  const brightness = count ? luminanceSum / count : 180;
  const meanEdge = edgeCount ? edgeSum / edgeCount : 0;
  return { brightness: Math.round(brightness), detail: Math.round(Math.min(100, meanEdge / 1.7)) };
}
