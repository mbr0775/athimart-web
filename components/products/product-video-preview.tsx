"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Play, X } from "lucide-react";
import { readProductVideo, videoPosterUrl, type ProductVideo } from "@/lib/products/product-video";
import styles from "./product-video-preview.module.css";

export function ProductVideoPoster({ video, name, className }: { video: ProductVideo; name: string; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const source = videoPosterUrl(video);
  return failed === source ? <span className={styles.posterFallback}>Product video</span> : (
    // Cloudinary supplies one fixed-size frame, without Vercel image transforms.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={source} alt={`${name} video preview`} loading="lazy" decoding="async" width={640} height={640}
      className={`${styles.poster} ${className ?? ""}`} onError={() => setFailed(source)} />
  );
}

export default function ProductVideoPreview({ video, name, compact = false, alignStart = false, onOpenChange }: {
  video?: ProductVideo | null; name: string; compact?: boolean; alignStart?: boolean; onOpenChange?: (open: boolean) => void;
}) {
  const safe = readProductVideo({ product_video: video });
  const [source, setSource] = useState<string | null>(null);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const open = Boolean(safe && source === safe.url);

  useEffect(() => {
    if (!open || !dialog.current) return;
    const element = dialog.current;
    const returnFocus = trigger.current;
    element.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      returnFocus?.focus({ preventScroll: true });
      onOpenChange?.(false);
    };
  }, [open, onOpenChange]);

  if (!safe) return null;
  const close = () => { setSource(null); onOpenChange?.(false); };
  return <>
    <button ref={trigger} type="button" className={styles.previewButton} data-compact={compact} data-align-start={alignStart} aria-label={`Play video for ${name}`}
      onClick={event => { event.preventDefault(); event.stopPropagation(); setSource(safe.url); setFailedSource(null); onOpenChange?.(true); }}>
      <Play size={18} fill="currentColor" aria-hidden="true" />{!compact && <span>Video</span>}
    </button>
    {open && createPortal(
      <dialog ref={dialog} className={styles.dialog} aria-labelledby={id} onClose={close}
        onClick={event => { if (event.target === event.currentTarget) close(); }}>
        <header className={styles.header}><h2 id={id}>{name}</h2><button type="button" onClick={close} aria-label="Close product video"><X size={22} aria-hidden="true" /></button></header>
        {failedSource === safe.url ? <p role="status" className={styles.error}>This video is unavailable right now. Close the preview to continue shopping.</p> : (
          <video key={safe.url} src={safe.url} poster={videoPosterUrl(safe)} controls playsInline autoPlay preload="none"
            aria-label={`${name} product video`} onError={() => setFailedSource(safe.url)} />
        )}
      </dialog>, document.body,
    )}
  </>;
}
