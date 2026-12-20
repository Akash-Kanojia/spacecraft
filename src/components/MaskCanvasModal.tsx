"use client";

import { useEffect, useRef, useState } from "react";
import { Paintbrush, RotateCcw, Check, X } from "lucide-react";

interface MaskCanvasModalProps {
  imageUrl: string;
  onCancel: () => void;
  onApplyMask: (maskDataUrl: string) => void;
}

/**
 * Generates a lossless PNG mask matching the exact natural dimensions of imageUrl:
 * White pixels (>127) = area for Nano Banana 3 to edit
 * Black pixels (0)    = area strictly preserved
 */
export function MaskCanvasModal({
  imageUrl,
  onCancel,
  onApplyMask,
}: MaskCanvasModalProps) {
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [brushSize, setBrushSize] = useState(48);
  const [drawing, setDrawing] = useState(false);
  const [hasStrokes, setHasStrokes] = useState(false);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: 1024,
    h: 768,
  });

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const w = img.naturalWidth || 1024;
      const h = img.naturalHeight || 768;
      setNaturalSize({ w, h });
      const canvas = displayCanvasRef.current;
      if (canvas) {
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx?.clearRect(0, 0, w, h);
      }
    };
    img.src = imageUrl;
  }, [imageUrl]);

  const paintAt = (clientX: number, clientY: number) => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "rgba(180, 101, 58, 0.55)";
    ctx.beginPath();
    ctx.arc(x, y, brushSize, 0, Math.PI * 2);
    ctx.fill();
    setHasStrokes(true);
  };

  const clearMask = () => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasStrokes(false);
  };

  const exportBinaryMask = () => {
    const displayCanvas = displayCanvasRef.current;
    if (!displayCanvas) return;
    const dCtx = displayCanvas.getContext("2d");
    if (!dCtx) return;

    const src = dCtx.getImageData(0, 0, naturalSize.w, naturalSize.h);
    const outCanvas = document.createElement("canvas");
    outCanvas.width = naturalSize.w;
    outCanvas.height = naturalSize.h;
    const outCtx = outCanvas.getContext("2d");
    if (!outCtx) return;

    const maskImg = outCtx.createImageData(naturalSize.w, naturalSize.h);
    for (let i = 0; i < src.data.length; i += 4) {
      const alpha = src.data[i + 3] ?? 0;
      const val = alpha > 20 ? 255 : 0;
      maskImg.data[i] = val;
      maskImg.data[i + 1] = val;
      maskImg.data[i + 2] = val;
      maskImg.data[i + 3] = 255;
    }
    outCtx.putImageData(maskImg, 0, 0);
    onApplyMask(outCanvas.toDataURL("image/png"));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div className="w-full max-w-3xl rounded-2xl border border-[#E6DFD5] bg-[#FAF8F5] p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Paintbrush className="h-4 w-4 text-[#B4653A]" />
            <h3 className="text-base font-semibold text-[#1F1B18]">
              Target Wall / Corner Mask (Nano Banana 3 Hard Mask)
            </h3>
          </div>
          <button
            onClick={onCancel}
            className="rounded-lg p-1 text-[#5E554D] hover:bg-[#E6DFD5]/50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-3 text-xs text-[#5E554D]">
          Paint over the exact niche, wall, or corner where custom furniture should be built. Unpainted areas stay 100% preserved.
        </p>

        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#E6DFD5] bg-black">
          <img
            src={imageUrl}
            alt="Room base"
            className="pointer-events-none h-full w-full select-none object-cover"
          />
          <canvas
            ref={displayCanvasRef}
            onPointerDown={(e) => {
              setDrawing(true);
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              paintAt(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (drawing) paintAt(e.clientX, e.clientY);
            }}
            onPointerUp={() => setDrawing(false)}
            className="absolute inset-0 h-full w-full cursor-crosshair touch-none"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <label className="text-xs font-medium text-[#5E554D]">
              Brush size
            </label>
            <input
              type="range"
              min={20}
              max={110}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="accent-[#B4653A]"
            />
            <button
              type="button"
              onClick={clearMask}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E6DFD5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1F1B18] hover:bg-[#F3EFE8]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-[#E6DFD5] bg-white px-3.5 py-2 text-xs font-medium text-[#5E554D] hover:bg-[#F3EFE8]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!hasStrokes}
              onClick={exportBinaryMask}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B4653A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#944E29] disabled:opacity-45"
            >
              <Check className="h-3.5 w-3.5" />
              Apply Hard Mask
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
