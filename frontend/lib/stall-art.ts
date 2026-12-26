/** Cloth colours a vendor can pick. Each is dark enough for white lettering. */
export const STALL_COLOURS = [
  { name: "Rani pink", value: "#c2185b" },
  { name: "Peacock", value: "#0b6e86" },
  { name: "Leaf green", value: "#0e6b4a" },
  { name: "Terracotta", value: "#b8430a" },
  { name: "Indigo", value: "#3b3a8f" },
  { name: "Maroon", value: "#7a1f2b" }
];

const toJpeg = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not prepare the picture. Please try again."))), "image/jpeg", 0.86));

function newCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare the picture. Please try again.");
  return { canvas, context };
}

/** Phone photos are often larger than the 5MB upload limit, so shrink them first. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw new Error("This photo can't be opened. Use a JPG or PNG.");
    });
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const { canvas, context } = newCanvas(Math.round(image.naturalWidth * scale), Math.round(image.naturalHeight * scale));
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await toJpeg(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawText(context: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, maxWidth: number) {
  const family = getComputedStyle(document.body).fontFamily;
  context.font = `800 ${size}px ${family}`;
  const fitted = Math.min(size, (size * maxWidth) / context.measureText(text).width);
  context.font = `800 ${fitted}px ${family}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#ffffff";
  context.fillText(text, x, y);
}

/** The banner and logo every stall needs before it can go live, made from the shop name and colour. */
export async function makeStallArt(shopName: string, colour: string): Promise<{ banner: Blob; logo: Blob }> {
  await document.fonts.ready;
  const { canvas: banner, context: wide } = newCanvas(1600, 900);
  wide.fillStyle = colour;
  wide.fillRect(0, 0, 1600, 900);
  const stripe = 100;
  for (let index = 0; index < 16; index += 1) {
    wide.fillStyle = index % 2 ? "#ffffff" : colour;
    wide.beginPath();
    wide.rect(index * stripe, 0, stripe, 190);
    wide.arc(index * stripe + stripe / 2, 190, stripe / 2, 0, Math.PI);
    wide.fill();
  }
  // Shop pages crop the banner and put the logo over its lower left, so the name sits high and central.
  drawText(wide, shopName, 800, 400, 130, 1000);

  const { canvas: logo, context: square } = newCanvas(512, 512);
  square.fillStyle = colour;
  square.fillRect(0, 0, 512, 512);
  const initials = shopName.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => Array.from(word)[0].toUpperCase()).join("");
  drawText(square, initials, 256, 268, 220, 340);
  return { banner: await toJpeg(banner), logo: await toJpeg(logo) };
}
