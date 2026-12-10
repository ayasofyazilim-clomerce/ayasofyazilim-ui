import {
  DownloadIcon,
  EyeIcon,
  EyeOffIcon,
  SearchIcon,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import Link from "next/link";
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { Button } from "@ayasofyazilim-clomerce/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@ayasofyazilim-clomerce/ui/components/popover";
import { Input } from "@ayasofyazilim-clomerce/ui/components/input";
import { lodash } from "@ayasofyazilim-clomerce/ui/lib/utils";

/** Every user-visible string the viewer's toolbar renders. */
export type DocumentViewerLabels = {
  zoomIn?: string;
  zoomOut?: string;
  /** The thumbnails button's name while the thumbnails are hidden. */
  showThumbnails?: string;
  /** The thumbnails button's name while the thumbnails are shown. */
  hideThumbnails?: string;
  download?: string;
  /** The search button's name and the search field's `aria-label`. */
  search?: string;
  /** The search field's placeholder. */
  searchPlaceholder?: string;
};

/** The English defaults for {@link DocumentViewerLabels}. */
export const DEFAULT_DOCUMENT_VIEWER_LABELS: Required<DocumentViewerLabels> = {
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  showThumbnails: "Show thumbnails",
  hideThumbnails: "Hide thumbnails",
  download: "Download",
  search: "Search",
  searchPlaceholder: "Search in document",
};

/** The smallest and largest zoom the toolbar allows by default. */
export const DEFAULT_DOCUMENT_VIEWER_MIN_ZOOM = 0.5;
export const DEFAULT_DOCUMENT_VIEWER_MAX_ZOOM = 3;
const ZOOM_STEP = 0.1;

const DocumentViewerLabelsContext = createContext<
  DocumentViewerLabels | undefined
>(undefined);

/** The context `DocumentViewer` uses to hand its `labels` to the built-in renderers. */
export function DocumentViewerLabelsProvider({
  value,
  children,
}: {
  value?: DocumentViewerLabels;
  children?: ReactNode;
}) {
  return (
    <DocumentViewerLabelsContext.Provider value={value}>
      {children}
    </DocumentViewerLabelsContext.Provider>
  );
}

/** The labels from the nearest provider merged over the English defaults. */
export function useDocumentViewerLabels(
  labels?: DocumentViewerLabels
): Required<DocumentViewerLabels> {
  const fromContext = useContext(DocumentViewerLabelsContext);
  return { ...DEFAULT_DOCUMENT_VIEWER_LABELS, ...fromContext, ...labels };
}

/** Steps `zoom` by `delta`, rounded to two decimals and kept within `[min, max]`. */
export function stepZoom(
  zoom: number,
  delta: number,
  min: number,
  max: number
) {
  return lodash.clamp(lodash.round(zoom + delta, 2), min, max);
}

export function Controllers({
  documentUri,
  zoom,
  setZoom,
  showThumbnail,
  setShowThumbnail,
  searchValue,
  setSearchValue,
  labels: labelsProp,
  minZoom = DEFAULT_DOCUMENT_VIEWER_MIN_ZOOM,
  maxZoom = DEFAULT_DOCUMENT_VIEWER_MAX_ZOOM,
}: {
  documentUri: string;
  zoom: number;
  setZoom: (zoom: number) => void;
  showThumbnail?: boolean;
  setShowThumbnail?: (show: boolean) => void;
  searchValue?: string;
  setSearchValue?: (value: string) => void;
  /** Overrides the labels from `DocumentViewer` (or the English defaults). */
  labels?: DocumentViewerLabels;
  /** Smallest zoom the zoom-out button reaches. Default 0.5. */
  minZoom?: number;
  /** Largest zoom the zoom-in button reaches. Default 3. */
  maxZoom?: number;
}) {
  const labels = useDocumentViewerLabels(labelsProp);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) {
      if (setSearchValue) {
        setSearchValue("");
      }
    }
  }, [open, setSearchValue]);

  const thumbnailLabel = showThumbnail
    ? labels.hideThumbnails
    : labels.showThumbnails;

  return (
    <div className="absolute top-4 right-6 flex gap-2 z-10 flex-col">
      {setShowThumbnail && (
        <Button
          variant="outline"
          size="icon"
          aria-label={thumbnailLabel}
          title={thumbnailLabel}
          onClick={() => setShowThumbnail(!showThumbnail)}
        >
          {showThumbnail ? (
            <EyeIcon className="size-4" />
          ) : (
            <EyeOffIcon className="size-4" />
          )}
        </Button>
      )}
      <Button
        variant="outline"
        size="icon"
        aria-label={labels.zoomOut}
        title={labels.zoomOut}
        disabled={zoom <= minZoom}
        onClick={() => setZoom(stepZoom(zoom, -ZOOM_STEP, minZoom, maxZoom))}
      >
        <ZoomOut className="size-4" />
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label={labels.zoomIn}
        title={labels.zoomIn}
        disabled={zoom >= maxZoom}
        onClick={() => setZoom(stepZoom(zoom, ZOOM_STEP, minZoom, maxZoom))}
      >
        <ZoomIn className="size-4" />
      </Button>
      <Button asChild variant="outline" size="icon">
        <Link
          href={documentUri}
          download
          target="_blank"
          aria-label={labels.download}
          title={labels.download}
        >
          <DownloadIcon className="size-4" />
        </Link>
      </Button>
      {setSearchValue && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label={labels.search}
              title={labels.search}
              onClick={() => setOpen(!open)}
            >
              <SearchIcon className="size-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-0" side="left">
            <div className="grid gap-4">
              <Input
                aria-label={labels.search}
                placeholder={labels.searchPlaceholder}
                defaultValue={searchValue}
                onChange={(e) => {
                  setSearchValue(e.target.value);
                }}
                className="col-span-2 h-8"
              />
            </div>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
