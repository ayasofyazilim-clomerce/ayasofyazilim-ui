"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@ayasofyazilim-clomerce/ui/lib/utils";

export type ImageCanvasLabels = {
  /** Accessible name of the canvas that shows the image. */
  image?: string;
  /** Shown, and announced, when the image cannot be loaded. */
  loadError?: string;
};

const DEFAULT_IMAGE_CANVAS_LABELS: Required<ImageCanvasLabels> = {
  image: "Image",
  loadError: "Failed to load image",
};

type Props = {
  imageUrl: string;
  /** Names and messages; English by default. */
  labels?: ImageCanvasLabels;
  zoom?: number;
  classNames?: {
    container?: string;
    canvas?: string;
  };
  minZoom?: number;
  maxZoom?: number;
  onZoomChange?: (zoom: number) => void;
};

export default function ImageCanvas({
  imageUrl,
  zoom = 1,
  classNames,
  onZoomChange,
  minZoom = 0.1,
  maxZoom = 5,
  labels,
}: Props) {
  const resolvedLabels = { ...DEFAULT_IMAGE_CANVAS_LABELS, ...labels };
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [currentZoom, setCurrentZoom] = useState(zoom);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hasError, setHasError] = useState(false);

  // Memoized rendering function
  const renderCanvas = useCallback(() => {
    if (!canvasRef.current) return;
    if (!image) {
      // The load error is shown as text over the canvas, not painted on it.
      const ctx = canvasRef.current.getContext("2d");
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      return;
    }
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Set canvas dimensions to match container
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;

    // Clear the canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Calculate the center of the canvas
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;

    // Calculate the scaled dimensions
    const scaledWidth = image.width * currentZoom;
    const scaledHeight = image.height * currentZoom;

    // Calculate position to center the image
    const x = centerX - scaledWidth / 2 + position.x;
    const y = centerY - scaledHeight / 2 + position.y;

    // Draw the image with the current zoom and position
    ctx.drawImage(image, x, y, scaledWidth, scaledHeight);
  }, [image, currentZoom, position]); // Load the image - optimized to properly clean up
  useEffect(() => {
    const img = new Image();

    setHasError(false);

    const onLoad = () => {
      setImage(img);
      // We need to wait for the next render cycle after setImage before rendering the canvas
      // This ensures the image state is updated before trying to render
      setTimeout(() => renderCanvas(), 0);
    };

    const onError = () => {
      setHasError(true);
      setImage(null);
      setTimeout(() => renderCanvas(), 0);
    };

    img.addEventListener("load", onLoad);
    img.addEventListener("error", onError);

    try {
      img.src = imageUrl;
      img.crossOrigin = "anonymous"; // Handle CORS if needed
      img.className = "border rounded-md";
    } catch {
      setHasError(true);
    }
    return () => {
      img.removeEventListener("load", onLoad);
      img.removeEventListener("error", onError);
      img.src = ""; // Clean up to avoid memory leaks
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageUrl]);

  // Ensure the canvas is drawn whenever image, zoom, or position changes
  useEffect(() => {
    if (image) {
      renderCanvas();
    }
  }, [image, currentZoom, position, renderCanvas]);

  // Handle window resize with requestAnimationFrame for better performance
  useEffect(() => {
    let frameId: number;
    let isResizing = false;

    const handleResize = () => {
      if (!isResizing) {
        isResizing = true;

        frameId = requestAnimationFrame(() => {
          renderCanvas();
          isResizing = false;
        });
      }
    };

    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(frameId);
    };
  }, [renderCanvas]);

  // Handle zoom changes from props
  useEffect(() => {
    if (zoom !== undefined) {
      // Set the zoom level
      if (zoom >= minZoom && zoom <= maxZoom && zoom !== currentZoom) {
        setCurrentZoom(zoom);
        if (onZoomChange) {
          onZoomChange(zoom);
        }
      }
    }
  }, [zoom, minZoom, maxZoom, currentZoom, onZoomChange]);

  // Mouse event handlers for dragging - memoized with useCallback
  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      setIsDragging(true);
      setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
    },
    [position],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!isDragging) return;

      e.preventDefault();
      setPosition({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    },
    [isDragging, dragStart],
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setIsDragging(false);
  }, []);
  const handleWheel = useCallback(
    (e: WheelEvent) => {
      e.preventDefault();

      // Calculate new zoom level
      const zoomFactor = 0.1;
      let newZoom = currentZoom;

      if (e.deltaY < 0) {
        // Zoom in
        newZoom = Math.min(currentZoom + zoomFactor, maxZoom);
      } else {
        // Zoom out
        newZoom = Math.max(currentZoom - zoomFactor, minZoom);
      }

      if (newZoom !== currentZoom) {
        setCurrentZoom(newZoom);
        if (onZoomChange) {
          onZoomChange(newZoom);
        }
      }
    },
    [currentZoom, minZoom, maxZoom, onZoomChange],
  ); // Add non-passive wheel event listener
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    canvas.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      canvas.removeEventListener("wheel", handleWheel);
    };
  }, [handleWheel]);

  return (
    <div className={cn(`relative w-full h-full`, classNames?.container)}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={resolvedLabels.image}
        className={cn(
          "w-full h-full cursor-grab",
          isDragging ? "cursor-grabbing" : "",
          classNames?.canvas,
        )}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        // onWheel handler removed and replaced with addEventListener above
      />
      {hasError && (
        <div
          role="alert"
          className="absolute inset-0 flex items-center justify-center bg-destructive/10 p-4 text-center text-sm text-destructive"
        >
          {resolvedLabels.loadError}
        </div>
      )}
    </div>
  );
}
