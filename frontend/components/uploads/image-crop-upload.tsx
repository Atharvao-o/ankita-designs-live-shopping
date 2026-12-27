"use client";

import Cropper, { Area } from "react-easy-crop";
import { ChangeEvent, useEffect, useState } from "react";
import { ImagePlus } from "lucide-react";
import { Notice } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { uploadImage } from "@/lib/api";
import { cn } from "@/lib/utils";

type UploadType = "product_image" | "profile_picture" | "stall_banner" | "vendor_logo" | "package_photo" | "advertisement_banner" | "exhibition_banner" | "subscription_payment_proof";

type CropPreset = {
  aspect: number;
  outputWidth: number;
  outputHeight: number;
  minWidth: number;
  minHeight: number;
  label: string;
};

const PRESETS: Record<"product" | "profile" | "banner" | "advertisement" | "logo" | "package", CropPreset> = {
  product: {
    aspect: 4 / 5,
    outputWidth: 1200,
    outputHeight: 1500,
    minWidth: 800,
    minHeight: 1000,
    label: "4:5 product image"
  },
  profile: {
    aspect: 1,
    outputWidth: 512,
    outputHeight: 512,
    minWidth: 300,
    minHeight: 300,
    label: "square profile picture"
  },
  banner: {
    aspect: 16 / 9,
    outputWidth: 1600,
    outputHeight: 900,
    minWidth: 1200,
    minHeight: 675,
    label: "16:9 stall banner"
  },
  advertisement: {
    aspect: 16 / 5,
    outputWidth: 1600,
    outputHeight: 500,
    minWidth: 1200,
    minHeight: 375,
    label: "16:5 advertisement banner"
  },
  logo: {
    aspect: 1,
    outputWidth: 512,
    outputHeight: 512,
    minWidth: 300,
    minHeight: 300,
    label: "square vendor logo"
  },
  package: {
    aspect: 4 / 3,
    outputWidth: 1200,
    outputHeight: 900,
    minWidth: 800,
    minHeight: 600,
    label: "package proof photo"
  }
};

export function ImageCropUpload({
  uploadType,
  preset = "product",
  value,
  onUploaded,
  label = "Upload image",
  className
}: {
  uploadType: UploadType;
  preset?: keyof typeof PRESETS;
  value?: string;
  onUploaded: (url: string) => void;
  label?: string;
  className?: string;
}) {
  const cropPreset = PRESETS[preset];
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceFileName, setSourceFileName] = useState("");
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [previewUrl, setPreviewUrl] = useState(value ?? "");
  const [warning, setWarning] = useState("");
  const [error, setError] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    setPreviewUrl(value ?? "");
  }, [value]);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  const helperText = preset === "advertisement" ? "JPG, PNG or WebP, up to 5 MB. Keep any text near the middle." : "JPG, PNG or WebP, up to 5 MB.";

  const selectImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    setError("");
    setWarning("");
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Upload JPG, PNG, or WebP images only.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be 5MB or smaller.");
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const dimensions = await readImageDimensions(objectUrl);
    if (dimensions.width < cropPreset.minWidth || dimensions.height < cropPreset.minHeight) {
      setWarning(`Recommended minimum is ${cropPreset.minWidth} x ${cropPreset.minHeight}. This image may look soft after cropping.`);
    }
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    setSourceUrl(objectUrl);
    setSourceFileName(file.name);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
  };

  const uploadCroppedImage = async () => {
    if (!sourceUrl || !croppedAreaPixels) {
      setError("Choose and crop an image first.");
      return;
    }
    setIsUploading(true);
    setError("");
    try {
      const blob = await cropImageToBlob(sourceUrl, croppedAreaPixels, cropPreset.outputWidth, cropPreset.outputHeight);
      const response = await uploadImage(uploadType, blob);
      setPreviewUrl(response.url);
      onUploaded(response.url);
      setSourceUrl("");
      setSourceFileName("");
      setWarning("");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not upload image.");
    } finally {
      setIsUploading(false);
    }
  };

  const previewSize = preset === "advertisement" ? "aspect-[16/5] w-full" : preset === "banner" ? "aspect-video w-full max-w-sm" : preset === "profile" || preset === "logo" ? "aspect-square w-24" : preset === "package" ? "aspect-[4/3] w-40" : "aspect-[4/5] w-24";

  return (
    <div className={cn("rounded-control border border-border bg-muted p-4", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-40">
          <p className="text-sm font-semibold text-foreground">{label}</p>
          <p className="mt-0.5 text-sm leading-5 text-muted-foreground">{helperText}</p>
        </div>
        <label className={cn(buttonStyles("secondary", "cursor-pointer gap-2 !px-4"), "focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background")}>
          <ImagePlus className="h-4 w-4" aria-hidden />
          {previewUrl ? "Change" : "Choose"}
          <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={`${label}: choose an image`} className="sr-only" onChange={selectImage} />
        </label>
      </div>

      {previewUrl && !sourceUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={previewUrl} alt={`${label} preview`} className={cn("mt-4 rounded-control border border-border bg-card object-cover", previewSize)} />
      ) : null}

      {sourceUrl ? (
        <div className="mt-4">
          <div className="relative h-72 overflow-hidden rounded-control border border-border bg-black">
            <Cropper
              image={sourceUrl}
              crop={crop}
              zoom={zoom}
              aspect={cropPreset.aspect}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_, areaPixels) => setCroppedAreaPixels(areaPixels)}
            />
          </div>
          <label className="mt-3 flex min-h-11 items-center gap-3 text-sm font-medium text-foreground">
            Zoom
            {/* Stops the form being sent with the old photo, or none, while this one is unfinished. */}
            <input ref={(input) => input?.setCustomValidity(isUploading ? "Wait for the photo to finish uploading." : "Press Use this image first, or Cancel to keep things as they were.")} type="range" min={1} max={3} step={0.05} value={zoom} onChange={(event) => setZoom(Number(event.target.value))} className="w-full accent-primary" />
          </label>
          <p className="truncate text-sm text-muted-foreground">{sourceFileName || cropPreset.label}</p>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={isUploading} onClick={uploadCroppedImage} className={buttonStyles("primary", "flex-1")}>{isUploading ? "Uploading…" : "Use this image"}</button>
            <button type="button" disabled={isUploading} onClick={() => { setSourceUrl(""); setWarning(""); setError(""); }} className={buttonStyles("ghost")}>Cancel</button>
          </div>
        </div>
      ) : null}

      {warning ? <Notice tone="warning" className="mt-3">{warning}</Notice> : null}
      {error ? <Notice tone="error" className="mt-3">{error}</Notice> : null}
    </div>
  );
}

function readImageDimensions(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = reject;
    image.src = src;
  });
}

async function cropImageToBlob(src: string, cropArea: Area, outputWidth: number, outputHeight: number): Promise<Blob> {
  const image = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = outputWidth;
  canvas.height = outputHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare image crop.");
  context.drawImage(
    image,
    cropArea.x,
    cropArea.y,
    cropArea.width,
    cropArea.height,
    0,
    0,
    outputWidth,
    outputHeight
  );
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not create cropped image."));
    }, "image/jpeg", 0.9);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.crossOrigin = "anonymous";
    image.src = src;
  });
}

