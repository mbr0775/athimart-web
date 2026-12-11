"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { flushSync, useFormStatus } from "react-dom";
import { MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS, readProductVideo, VIDEO_CARD_FRAMES, type VideoCardFrame, type ProductVideo } from "@/lib/products/product-video";
import { isAbayaProduct } from "@/lib/products/abaya-details";

type UploadTicket = { publicId: string; ownerId: string; expires: number; ticketProof: string;
  parameters: Record<string, string | number>; signature: string; apiKey: string; uploadUrl: string };

async function api(body: object, signal: AbortSignal) {
  const response = await fetch("/api/product-videos", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Video upload failed. Please retry.", { cause: response.status === 422 ? "reupload" : undefined });
  return data;
}

function durationOf(file: File, signal: AbortSignal): Promise<number> {
  return new Promise((resolve, reject) => {
    const element = document.createElement("video");
    const url = URL.createObjectURL(file);
    const clean = () => { clearTimeout(timeout); signal.removeEventListener("abort", abort); element.onloadedmetadata = null; element.onerror = null; element.removeAttribute("src"); element.load(); URL.revokeObjectURL(url); };
    const abort = () => { clean(); reject(new DOMException("Cancelled", "AbortError")); };
    const timeout = setTimeout(() => { clean(); reject(new Error("This video could not be read. Try another MP4.")); }, 15000);
    element.preload = "metadata";
    element.onloadedmetadata = () => { const duration = element.duration; clean(); resolve(duration); };
    element.onerror = () => { clean(); reject(new Error("This video could not be read. Use a browser-compatible MP4.")); };
    signal.addEventListener("abort", abort, { once: true });
    element.src = url;
  });
}

export default function ProductVideoUploader({ initialAttributes = {}, error: serverError }: {
  initialAttributes?: Record<string, unknown>; error?: string;
}) {
  const id = useId();
  const { pending } = useFormStatus();
  const root = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const xhr = useRef<XMLHttpRequest | null>(null);
  const uploaded = useRef<UploadTicket | null>(null);
  const busyRef = useRef(false);
  const selectedRef = useRef(false);
  const selectedFile = useRef<File | null>(null);
  const configuredRef = useRef(false);
  const uploadTask = useRef<Promise<boolean> | null>(null);
  const saveQueued = useRef(false);
  const previewRef = useRef("");
  const [video, setVideo] = useState<ProductVideo | null>(() => readProductVideo(initialAttributes));
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [setupError, setSetupError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [savingAfterUpload, setSavingAfterUpload] = useState(false);
  const [frame, setFrame] = useState<VideoCardFrame>("standard");
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);

  const clearPreview = useCallback(() => {
    URL.revokeObjectURL(previewRef.current); previewRef.current = ""; setPreview("");
    setDimensions(null);
  }, []);

  function cancel() {
    controller.current?.abort(); xhr.current?.abort();
    busyRef.current = false; setBusy(false); setFile(null); setProgress(""); setError(""); uploaded.current = null;
    selectedRef.current = false;
    selectedFile.current = null;
    uploadTask.current = null;
    clearPreview();
    if (input.current) input.current.value = "";
  }

  const upload = useCallback(async (): Promise<boolean> => {
    if (uploadTask.current) return uploadTask.current;
    const file = selectedFile.current;
    if (!file || !configuredRef.current) {
      setError("Video uploads are unavailable. Clear the selected video to save without it, or retry once video setup is ready.");
      return false;
    }
    const perform = async () => {
      busyRef.current = true; setBusy(true); setError("");
      const abort = new AbortController(); controller.current = abort;
      try {
        if (file.type !== "video/mp4" || !/\.mp4$/i.test(file.name) || file.size <= 0 || file.size > MAX_VIDEO_BYTES) {
          throw new Error("Select an MP4 video no larger than 10 MB.");
        }
        setProgress("Checking video…");
        const duration = await durationOf(file, abort.signal);
        if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_VIDEO_SECONDS) throw new Error("Choose a video no longer than 30 seconds.");
        let ticket = uploaded.current;
        if (!ticket || ticket.expires <= Date.now()) {
          ticket = await api({ action: "sign" }, abort.signal) as UploadTicket;
          const body = new FormData();
          body.set("file", file);
          for (const [key, value] of Object.entries(ticket.parameters)) body.set(key, String(value));
          body.set("api_key", ticket.apiKey); body.set("signature", ticket.signature);
          setProgress("Uploading video: 0%");
          await new Promise<void>((resolve, reject) => {
            const request = new XMLHttpRequest(); xhr.current = request;
            const onAbort = () => request.abort();
            const clean = () => abort.signal.removeEventListener("abort", onAbort);
            request.open("POST", ticket!.uploadUrl);
            request.timeout = 120000;
            request.upload.onprogress = event => { if (event.lengthComputable) setProgress(`Uploading video: ${Math.round(event.loaded / event.total * 100)}%`); };
            request.onload = () => { clean(); if (request.status >= 200 && request.status < 300) resolve(); else reject(new Error("The video could not be uploaded. Check your connection and retry.")); };
            request.onerror = () => { clean(); reject(new Error("Connection lost. Please retry your video upload.")); };
            request.ontimeout = () => { clean(); reject(new Error("The upload timed out. Please retry.")); };
            request.onabort = () => { clean(); reject(new DOMException("Cancelled", "AbortError")); };
            abort.signal.addEventListener("abort", onAbort, { once: true });
            request.send(body);
          });
          uploaded.current = ticket;
        }
        setProgress("Verifying video…");
        const result = await api({ action: "verify", ...ticket }, abort.signal);
        const verified = readProductVideo({ product_video: result.video });
        if (!verified) throw new Error("The video could not be verified. Please retry.");
        // A resumed form submit must see the verified receipt in the actual DOM,
        // rather than the previous render's empty hidden field or pending flag.
        flushSync(() => {
          setVideo(verified); setFile(null); setBusy(false);
          uploaded.current = null; selectedRef.current = false; selectedFile.current = null;
          clearPreview();
          if (input.current) input.current.value = "";
          setProgress(saveQueued.current ? "Video uploaded. Saving your product…" : "Video uploaded. Save the product to keep it.");
        });
        return true;
      } catch (error) {
        if (error instanceof Error && error.cause === "reupload") uploaded.current = null;
        if (!abort.signal.aborted) { setProgress(""); setError(error instanceof Error ? error.message : "Video upload failed. Please retry."); }
        return false;
      } finally {
        if (!abort.signal.aborted) { busyRef.current = false; setBusy(false); }
      }
    };
    const task = perform();
    uploadTask.current = task;
    try { return await task; }
    finally { if (uploadTask.current === task) uploadTask.current = null; }
  }, [clearPreview]);

  useEffect(() => {
    let active = true;
    const abort = new AbortController();
    fetch("/api/product-videos", { signal: abort.signal }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Video setup could not be checked. Reload this page to retry.");
      if (!active) return;
      configuredRef.current = data.configured === true;
      setConfigured(configuredRef.current);
    }).catch(error => { if (!abort.signal.aborted) setSetupError(error.message); });
    const form = root.current?.closest("form");
    const syncFrame = (event?: Event) => {
      const name = (event?.target as HTMLInputElement | null)?.name;
      if (event && name !== "category" && name !== "subCategory") return;
      const read = (name: string) => (form?.elements.namedItem(name) as HTMLInputElement | null)?.value ?? "";
      setFrame(isAbayaProduct(read("category"), read("subCategory")) ? "abaya" : "standard");
    };
    syncFrame();
    const beforeSave = async (event: Event) => {
      if (!busyRef.current && !selectedRef.current) return;
      event.preventDefault();
      if (saveQueued.current) return;
      saveQueued.current = true;
      setSavingAfterUpload(true);
      const submitter = (event as SubmitEvent).submitter;
      try {
        const complete = await upload();
        if (active && complete && form?.isConnected) {
          flushSync(() => setSavingAfterUpload(false));
          form.requestSubmit(submitter ?? undefined);
        }
      } finally {
        saveQueued.current = false;
        if (active) setSavingAfterUpload(false);
      }
    };
    const warn = (event: BeforeUnloadEvent) => { if (busyRef.current) event.preventDefault(); };
    form?.addEventListener("submit", beforeSave, true);
    form?.addEventListener("change", syncFrame);
    window.addEventListener("beforeunload", warn);
    return () => {
      active = false; abort.abort(); controller.current?.abort(); xhr.current?.abort();
      URL.revokeObjectURL(previewRef.current);
      form?.removeEventListener("submit", beforeSave, true);
      form?.removeEventListener("change", syncFrame);
      window.removeEventListener("beforeunload", warn);
    };
  }, [upload]);

  const cardFrame = VIDEO_CARD_FRAMES[frame];

  const buttonClass = "min-h-11 rounded-xl border border-[var(--border)] px-4 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)] disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <section ref={root} className="my-6 min-w-0 space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5" aria-labelledby={`${id}-title`} data-product-field="productVideo">
      <h2 id={`${id}-title`} className="athimart-label">Product video <span className="normal-case tracking-normal">(optional)</span></h2>
      <p id={`${id}-help`} className="text-sm leading-6 text-[var(--text-soft)]">Add one short product video. MP4 · up to 30 seconds · maximum 10 MB. Use H.264 video with AAC audio.</p>
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-4 text-sm leading-6">
        <p className="font-medium">Recommended size: {cardFrame.dimensions} · {cardFrame.label}</p>
        <p>Keep the whole product in view, with space above and below. Crop your footage to these dimensions in your video editor before uploading for the closest card fit.</p>
        <p className="mt-2 text-[var(--text-soft)]">The preview fits your full video inside the card frame. Wide videos may show empty space above and below.</p>
      </div>
      <input type="hidden" name="productVideo" value={video ? JSON.stringify(video) : ""} />
      <input type="hidden" name="productVideoPending" value={busy || file ? "true" : "false"} />
      {configured === false && <p role="status" className="text-sm leading-6">Video uploads aren’t available yet. You can save this product without a video.</p>}
      {setupError && <p role="alert" className="text-sm text-[var(--sale)]">{setupError}</p>}
      {(preview || video) && <div className="space-y-3">
        <label htmlFor={`${id}-frame`} className="block text-sm font-medium">Preview card shape</label>
        <select id={`${id}-frame`} value={frame} onChange={event => setFrame(event.target.value as VideoCardFrame)}
          className="min-h-11 max-w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm">
          {Object.entries(VIDEO_CARD_FRAMES).map(([value, option]) => <option key={value} value={value}>{option.label}</option>)}
        </select>
        <div className="w-full max-w-xs overflow-hidden rounded-xl bg-black" style={{ aspectRatio: cardFrame.ratio }} data-video-card-preview={frame}>
          <video key={preview || video!.url} controls playsInline preload="metadata" src={preview || video!.url}
            aria-label={file ? "Selected product video preview" : "Uploaded product video preview"}
            onLoadedMetadata={event => {
              const { videoWidth: width, videoHeight: height } = event.currentTarget;
              setDimensions(width > 0 && height > 0 ? { width, height } : null);
            }} className="h-full w-full object-contain" />
        </div>
        {dimensions && <p className="text-xs leading-5 text-[var(--text-soft)]">Your video: {dimensions.width} × {dimensions.height} px. Recommended: {cardFrame.dimensions}.</p>}
      </div>}
      <div className="space-y-2">
        <label htmlFor={`${id}-file`} className="block text-sm font-medium">{video ? "Replace product video" : "Select product video"}</label>
        <input ref={input} id={`${id}-file`} type="file" accept="video/mp4,.mp4" disabled={!configured || busy || pending}
          aria-describedby={`${id}-help ${id}-status`} className="block min-h-11 w-full min-w-0 max-w-full text-sm file:mr-3 file:min-h-11 file:rounded-xl file:border file:border-[var(--border)] file:bg-transparent file:px-4"
          onChange={event => {
            uploaded.current = null; const next = event.target.files?.[0] ?? null;
            selectedFile.current = next;
            selectedRef.current = Boolean(next); setFile(next); setError(""); setProgress("");
            clearPreview();
            if (next) { previewRef.current = URL.createObjectURL(next); setPreview(previewRef.current); }
          }} />
      </div>
      <div className="flex flex-wrap gap-3">
        {file && <button type="button" onClick={upload} disabled={!configured || busy || pending} className={buttonClass}>{error ? "Retry video upload" : "Upload video"}</button>}
        {(file || busy) && <button type="button" onClick={cancel} disabled={pending} className={buttonClass}>{busy ? "Cancel upload" : "Clear selected video"}</button>}
        {video && <button type="button" disabled={busy || pending} className={buttonClass} onClick={() => { setVideo(null); cancel(); }}>Remove video</button>}
      </div>
      <p id={`${id}-status`} role="status" aria-live="polite" className="text-sm">{progress}</p>
      {savingAfterUpload && <p role="status" className="text-sm">Finishing your video upload before saving. Keep this page open.</p>}
      {(error || serverError) && <p role="alert" className="text-sm text-[var(--sale)]">{error || serverError}</p>}
      {file && !busy && <p className="text-sm text-[var(--text-soft)]">Saving the product will upload and verify this video first. You can also use Upload video, or clear the selection to keep your current video.</p>}
      {video && <p className="text-xs leading-5 text-[var(--text-soft)]">Removal or replacement takes effect when you save the product.</p>}
    </section>
  );
}
