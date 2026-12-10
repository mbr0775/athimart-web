// components/admin/product-image-uploader.tsx

"use client";

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  LoaderCircle,
  Star,
  Trash2,
  UploadCloud,
} from "lucide-react";
import Image from "next/image";
import {
  useEffect,
  useRef,
  useState,
} from "react";

import { createClient } from "@/lib/supabase/client";
import ColourImageUploadPrompt from "./colour-image-upload-prompt";
import { isClothingProduct } from "@/lib/products/clothing-variants";
import { readVariant } from "@/lib/products/product-variants";
import { COLOUR_OPTIONS_KEY, colourGalleryUrls, normalizeColour, readColourImageMap } from "@/lib/products/product-colour-images";

interface ProductImageUploaderProps {
  initialUrls?: string[];
  maximumImages?: number;
  allowEmpty?: boolean;
  initialAttributes?: Record<string, unknown>;
}

const allowedImageTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const maximumFileSize =
  5 * 1024 * 1024;

function getUniqueUrls(
  imageUrls: string[],
  maximumImages: number
): string[] {
  return Array.from(
    new Set(
      imageUrls
        .map((imageUrl) =>
          imageUrl.trim()
        )
        .filter(Boolean)
    )
  ).slice(0, maximumImages);
}

function getFileExtension(
  file: File
): string {
  const extension =
    file.name
      .split(".")
      .pop()
      ?.toLowerCase();

  if (
    extension === "jpg" ||
    extension === "jpeg" ||
    extension === "png" ||
    extension === "webp"
  ) {
    return extension === "jpeg"
      ? "jpg"
      : extension;
  }

  switch (file.type) {
    case "image/png":
      return "png";

    case "image/webp":
      return "webp";

    default:
      return "jpg";
  }
}

function formatFileSize(
  bytes: number
): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  const kilobytes =
    bytes / 1024;

  if (kilobytes < 1024) {
    return `${kilobytes.toFixed(
      0
    )} KB`;
  }

  const megabytes =
    kilobytes / 1024;

  return `${megabytes.toFixed(
    1
  )} MB`;
}

export function ProductImageUploader({
  initialUrls = [],
  maximumImages = 6,
  allowEmpty = false,
  initialAttributes = {},
}: Readonly<ProductImageUploaderProps>) {
  const root = useRef<HTMLDivElement>(null);
  const [savedColours] = useState(() => [
    ...((Array.isArray(initialAttributes[COLOUR_OPTIONS_KEY]) ? initialAttributes[COLOUR_OPTIONS_KEY] : []) as string[]),
    readVariant(initialAttributes).values.colour ?? "",
  ].filter((value): value is string => typeof value === "string" && Boolean(value)));
  const [isClothing, setIsClothing] = useState(false);
  const [colours, setColours] = useState<string[]>(savedColours);
  const [imageColours, setImageColours] = useState(() => readColourImageMap(initialAttributes));
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const fileInputRef =
    useRef<HTMLInputElement>(
      null
    );

  const [imageUrls, setImageUrls] =
    useState<string[]>(() =>
      getUniqueUrls(
        colourGalleryUrls(initialAttributes, initialUrls),
        maximumImages
      )
    );

  const [uploading, setUploading] =
    useState(false);

  const [uploadProgress, setUploadProgress] =
    useState("");

  const [error, setError] =
    useState("");

  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form) return;
    const read = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? "";
    const sync = () => {
      setIsClothing(isClothingProduct(read("category"), read("subCategory")));
      let rows: { values?: { colour?: string } }[] = [];
      try { const value = JSON.parse(read("variantRows") || "[]"); if (Array.isArray(value)) rows = value; }
      catch { /* Ignore an unfinished variant entry while editing the form. */ }
      const available = [...savedColours, ...rows.flatMap(row => typeof row.values?.colour === "string" ? [row.values.colour.trim()] : [])];
      const nextColours = [...new Map(available.filter(Boolean).map(colour => [normalizeColour(colour), colour])).values()];
      setColours(current => current.length === nextColours.length && current.every((colour, index) => colour === nextColours[index])
        ? current : nextColours);
    };
    const afterChange = (event?: Event) => {
      // A native select emits input before React handles change. Rebuilding its
      // options on that input can restore the previous controlled value before
      // the chosen photo colour reaches its own onChange handler.
      if (event && event.type !== "productvariantschange") {
        const name = (event.target as HTMLInputElement | HTMLSelectElement | null)?.name;
        if (name !== "category" && name !== "subCategory" && name !== "variantRows") return;
      }
      queueMicrotask(sync);
    };
    afterChange();
    form.addEventListener("change", afterChange);
    form.addEventListener("input", afterChange);
    form.addEventListener("productvariantschange", afterChange);
    return () => {
      form.removeEventListener("change", afterChange);
      form.removeEventListener("input", afterChange);
      form.removeEventListener("productvariantschange", afterChange);
    };
  }, [savedColours]);

  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form) return;
    const beforeSave = (event: Event) => {
      if (!uploading && !pendingFiles.length) return;
      event.preventDefault();
      setError("Finish uploading and assigning colours to your photos before saving.");
      root.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    form.addEventListener("submit", beforeSave, true);
    return () => form.removeEventListener("submit", beforeSave, true);
  }, [uploading, pendingFiles.length]);

  const availableSlots =
    Math.max(
      maximumImages -
        imageUrls.length,
      0
    );

  function openFilePicker() {
    if (
      uploading ||
      availableSlots <= 0
    ) {
      return;
    }

    fileInputRef.current?.click();
  }

  async function uploadImages(
    files: File[],
    assignments: string[] = [],
  ) {
    setError("");
    setUploadProgress("");

    if (files.length === 0) {
      return;
    }

    if (availableSlots <= 0) {
      setError(
        `You can upload a maximum of ${maximumImages} images.`
      );

      return;
    }

    if (
      files.length >
      availableSlots
    ) {
      setError(
        `Only ${availableSlots} more ${
          availableSlots === 1
            ? "image"
            : "images"
        } can be added.`
      );

      return;
    }

    for (const file of files) {
      if (
        !allowedImageTypes.has(
          file.type
        )
      ) {
        setError(
          `${file.name} is not supported. Select JPG, PNG or WebP images.`
        );

        return;
      }

      if (
        file.size >
        maximumFileSize
      ) {
        setError(
          `${file.name} is ${formatFileSize(
            file.size
          )}. Each image must be 5 MB or smaller.`
        );

        return;
      }

      if (file.size <= 0) {
        setError(
          `${file.name} is empty and cannot be uploaded.`
        );

        return;
      }
    }

    setUploading(true);

    const uploadedUrls: string[] =
      [];

    try {
      const athimartClient =
        createClient();

      const {
        data: userData,
        error: userError,
      } =
        await athimartClient.auth.getUser();

      if (
        userError ||
        !userData.user
      ) {
        throw new Error(
          "Your AthiMart session has expired. Sign in again before uploading images."
        );
      }

      const baseTimestamp =
        Date.now();

      for (
        let index = 0;
        index < files.length;
        index += 1
      ) {
        const file =
          files[index];

        setUploadProgress(
          `Uploading image ${
            index + 1
          } of ${files.length}...`
        );

        const extension =
          getFileExtension(
            file
          );

        /*
         * Matches the AthiMart mobile
         * application image structure:
         *
         * authenticated-user-id/timestamp.jpg
         */
        const timestamp =
          baseTimestamp +
          index;

        const storagePath =
          `${userData.user.id}/${timestamp}.${extension}`;

        const {
          error: uploadError,
        } =
          await athimartClient.storage
            .from(
              "product-images"
            )
            .upload(
              storagePath,
              file,
              {
                cacheControl:
                  "3600",

                contentType:
                  file.type,

                upsert: false,
              }
            );

        if (uploadError) {
          throw new Error(
            `Unable to upload ${file.name}: ${uploadError.message}`
          );
        }

        const {
          data:
            publicUrlData,
        } =
          athimartClient.storage
            .from(
              "product-images"
            )
            .getPublicUrl(
              storagePath
            );

        if (
          !publicUrlData.publicUrl
        ) {
          throw new Error(
            `A public image URL could not be created for ${file.name}.`
          );
        }

        uploadedUrls.push(
          publicUrlData.publicUrl
        );
      }

      setImageUrls(
        (currentUrls) =>
          getUniqueUrls(
            [
              ...currentUrls,
              ...uploadedUrls,
            ],
            maximumImages
          )
      );

      setUploadProgress(
        files.length === 1
          ? "Image uploaded successfully."
          : `${files.length} images uploaded successfully.`
      );
    } catch (uploadError) {
      /*
       * Keep URLs for files that were
       * successfully uploaded before
       * another file failed.
       */
      if (
        uploadedUrls.length >
        0
      ) {
        setImageUrls(
          (currentUrls) =>
            getUniqueUrls(
              [
                ...currentUrls,
                ...uploadedUrls,
              ],
              maximumImages
            )
        );
      }

      setError(
        uploadError instanceof
          Error
          ? uploadError.message
          : "The images could not be uploaded to the AthiMart server."
      );

      setUploadProgress("");
    } finally {
      if (uploadedUrls.length) setImageColours(current => ({ ...current,
        ...Object.fromEntries(uploadedUrls.map((url, index) => [url, assignments[index] ?? ""])) }));
      setUploading(false);

      if (
        fileInputRef.current
      ) {
        fileInputRef.current.value =
          "";
      }
    }
  }

  function removeImage(
    imageIndex: number
  ) {
    if (uploading) {
      return;
    }

    setImageUrls(
      (currentUrls) =>
        currentUrls.filter(
          (
            _imageUrl,
            currentIndex
          ) =>
            currentIndex !==
            imageIndex
        )
    );

    setError("");
    setUploadProgress("");
  }

  function makePrimary(
    imageIndex: number
  ) {
    if (
      uploading ||
      imageIndex === 0
    ) {
      return;
    }

    setImageUrls(
      (currentUrls) => {
        const nextUrls = [
          ...currentUrls,
        ];

        const selectedImage =
          nextUrls[
            imageIndex
          ];

        if (!selectedImage) {
          return currentUrls;
        }

        nextUrls.splice(
          imageIndex,
          1
        );

        nextUrls.unshift(
          selectedImage
        );

        return nextUrls;
      }
    );

    setError("");
    setUploadProgress("");
  }

  function moveImage(
    imageIndex: number,
    direction:
      | "left"
      | "right"
  ) {
    if (uploading) {
      return;
    }

    setImageUrls(
      (currentUrls) => {
        const destinationIndex =
          direction === "left"
            ? imageIndex - 1
            : imageIndex + 1;

        if (
          destinationIndex < 0 ||
          destinationIndex >=
            currentUrls.length
        ) {
          return currentUrls;
        }

        const nextUrls = [
          ...currentUrls,
        ];

        [
          nextUrls[imageIndex],
          nextUrls[
            destinationIndex
          ],
        ] = [
          nextUrls[
            destinationIndex
          ],
          nextUrls[imageIndex],
        ];

        return nextUrls;
      }
    );

    setError("");
    setUploadProgress("");
  }

  return (
    <div ref={root}>
      <input type="hidden" name="imageUploadPending" value={String(uploading || pendingFiles.length > 0)} />
      {isClothing && <input type="hidden" name="colourImages" value={JSON.stringify(Object.fromEntries(imageUrls.map(url => [url, imageColours[url] ?? ""])))} />}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={uploading}
        aria-label="Select product images"
        className="sr-only"
        onChange={(event) => {
          const files =
            Array.from(
              event.target.files ??
                []
            );

          if (isClothing && files.length) {
            if (files.length > availableSlots || files.some(file => !allowedImageTypes.has(file.type) || file.size <= 0 || file.size > maximumFileSize)) {
              setError(`Choose up to ${availableSlots} JPG, PNG or WebP photos, at most 5 MB each.`);
              event.target.value = "";
              return;
            }
            setError("");
            setPendingFiles(files);
          } else void uploadImages(files);
        }}
      />

      {/*
       * This is the only imageUrls field
       * submitted with the parent form.
       *
       * The first line is treated as the
       * primary product image.
       */}
      <input
        type="hidden"
        name="imageUrls"
        value={imageUrls.join(
          "\n"
        )}
      />

      {/* Upload control */}
      <button
        type="button"
        disabled={
          uploading || pendingFiles.length > 0 ||
          availableSlots <= 0
        }
        onClick={
          openFilePicker
        }
        className="flex min-h-36 w-full flex-col items-center justify-center border-2 border-dashed border-[var(--border-strong)] bg-[var(--linen-light)] px-5 py-6 text-center transition-colors hover:border-[var(--brand-blue)] hover:bg-[var(--brand-blue-soft)] disabled:cursor-not-allowed disabled:opacity-60 rounded-full"
      >
        {uploading ? (
          <LoaderCircle
            aria-hidden="true"
            className="h-8 w-8 animate-spin text-[var(--brand-blue)]"
            strokeWidth={1.7}
          />
        ) : (
          <UploadCloud
            aria-hidden="true"
            className="h-8 w-8 text-[var(--brand-blue)]"
            strokeWidth={1.7}
          />
        )}

        <span className="mt-3 font-body text-sm font-semibold text-[var(--brand-blue-dark)]">
          {uploading
            ? uploadProgress ||
              "Uploading images..."
            : availableSlots <=
                0
              ? "Maximum images reached"
              : "Select product images"}
        </span>

        <span className="mt-2 font-body text-xs leading-5 text-[var(--text-muted)]">
          JPG, PNG or WebP · Maximum
          5 MB each
        </span>

        <span className="mt-1 font-body text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-orange-dark)]">
          {imageUrls.length} of{" "}
          {maximumImages} images used
        </span>
      </button>

      {pendingFiles.length > 0 && <ColourImageUploadPrompt files={pendingFiles} colours={colours} uploading={uploading}
        onUpload={assignments => { void uploadImages(pendingFiles, assignments).finally(() => setPendingFiles([])); }}
        onCancel={() => { setPendingFiles([]); setError(""); if (fileInputRef.current) fileInputRef.current.value = ""; }} />}

      {/* Error message */}
      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 border-l-4 border-[var(--sale)] bg-red-50 px-4 py-3"
        >
          <AlertCircle
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sale)]"
            strokeWidth={1.8}
          />

          <p className="font-body text-xs leading-5 text-[var(--sale)]">
            {error}
          </p>
        </div>
      )}

      {/* Upload success */}
      {!error &&
        uploadProgress &&
        !uploading && (
          <div
            role="status"
            className="mt-4 border-l-4 border-[var(--success)] bg-green-50 px-4 py-3"
          >
            <p className="font-body text-xs font-semibold leading-5 text-[var(--success)]">
              {uploadProgress}
            </p>
          </div>
        )}

      {/* Ordering reminder */}
      {imageUrls.length > 0 && (
        <div className="mt-5 flex items-start gap-3 border-l-4 border-[var(--brand-blue)] bg-[var(--brand-blue-soft)] px-4 py-3">
          <Star
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-blue)]"
            strokeWidth={1.8}
          />

          <p className="font-body text-xs leading-5 text-[var(--text-soft)]">
            {isClothing ? "The first photo assigned to each colour is its main photo. Reorder photos or use Make Primary to change it. General photos appear after the selected colour’s photos." : <>Image number 1 is the
            primary image. Use the
            arrows to change the image
            order or select Make
            Primary.</>}
          </p>
        </div>
      )}

      {/* Image cards */}
      {imageUrls.length > 0 ? (
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {imageUrls.map(
            (
              imageUrl,
              imageIndex
            ) => {
              const isPrimary =
                isClothing && imageColours[imageUrl]
                  ? imageUrls.find(url => normalizeColour(imageColours[url] ?? "") === normalizeColour(imageColours[imageUrl])) === imageUrl
                  : imageIndex === 0;

              const canMoveLeft =
                imageIndex > 0;

              const canMoveRight =
                imageIndex <
                imageUrls.length -
                  1;

              return (
                <article
                  key={imageUrl}
                  className={`border bg-[var(--surface)] p-3 ${
                    isPrimary
                      ? "border-[var(--brand-blue)]"
                      : "border-[var(--border)]"
                  }`}
                >
                  <div className="relative aspect-square overflow-hidden bg-[var(--linen-light)]">
                    <Image
                      src={imageUrl}
                      alt={
                        isPrimary
                          ? "Primary product image"
                          : `Product image ${
                              imageIndex +
                              1
                            }`
                      }
                      fill
                      sizes="(max-width: 640px) 100vw, 320px"
                      className="object-contain p-3"
                    />

                    {/* Image number */}
                    <span className="absolute left-2 top-2 flex h-8 min-w-8 items-center justify-center bg-[var(--surface)] px-2 font-body text-[10px] font-bold text-[var(--brand-blue-dark)] shadow">
                      {imageIndex + 1}
                    </span>

                    {/* Primary badge */}
                    {isPrimary && (
                      <span className="absolute right-2 top-2 inline-flex min-h-8 items-center gap-1.5 bg-[var(--brand-blue)] px-3 font-body text-[8px] font-semibold uppercase tracking-[0.12em] text-white! shadow">
                        <Star
                          aria-hidden="true"
                          className="h-3.5 w-3.5 fill-current text-white!"
                          strokeWidth={1.8}
                        />

                        <span className="text-white!">
                          {isClothing && imageColours[imageUrl] ? "Colour primary" : "Primary"}
                        </span>
                      </span>
                    )}
                  </div>

                  {/* Ordering controls */}
                  {isClothing && <label className="mt-3 block text-sm font-medium">
                    Colour for image {imageIndex + 1}
                    <select value={imageColours[imageUrl] ?? ""} disabled={uploading}
                      onChange={event => {
                        const colour = event.target.value;
                        setImageColours(current => ({ ...current, [imageUrl]: colour }));
                      }}
                      className="mt-2 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[var(--text)]">
                      <option value="">All colours / general photo</option>
                      {imageColours[imageUrl] && !colours.includes(imageColours[imageUrl]) && <option value={imageColours[imageUrl]}>{imageColours[imageUrl]} (check variant colour)</option>}
                      {colours.map(colour => <option key={colour} value={colour}>{colour}</option>)}
                    </select>
                  </label>}
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={
                        uploading ||
                        !canMoveLeft
                      }
                      onClick={() =>
                        moveImage(
                          imageIndex,
                          "left"
                        )
                      }
                      aria-label={`Move product image ${
                        imageIndex + 1
                      } left`}
                      className="inline-flex min-h-10 items-center justify-center gap-2 border border-[var(--border)] bg-[var(--surface)] px-3 font-body text-[8px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)] transition-colors hover:border-[var(--brand-blue)] hover:text-[var(--brand-blue)] disabled:cursor-not-allowed disabled:opacity-35 rounded-full"
                    >
                      <ArrowLeft
                        aria-hidden="true"
                        className="h-4 w-4"
                        strokeWidth={1.8}
                      />

                      <span>
                        Left
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={
                        uploading ||
                        !canMoveRight
                      }
                      onClick={() =>
                        moveImage(
                          imageIndex,
                          "right"
                        )
                      }
                      aria-label={`Move product image ${
                        imageIndex + 1
                      } right`}
                      className="inline-flex min-h-10 items-center justify-center gap-2 border border-[var(--border)] bg-[var(--surface)] px-3 font-body text-[8px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)] transition-colors hover:border-[var(--brand-blue)] hover:text-[var(--brand-blue)] disabled:cursor-not-allowed disabled:opacity-35 rounded-full"
                    >
                      <span>
                        Right
                      </span>

                      <ArrowRight
                        aria-hidden="true"
                        className="h-4 w-4"
                        strokeWidth={1.8}
                      />
                    </button>
                  </div>

                  {/* Primary and remove controls */}
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={
                        uploading ||
                        isPrimary
                      }
                      onClick={() =>
                        makePrimary(
                          imageIndex
                        )
                      }
                      className="inline-flex min-h-10 items-center justify-center gap-2 border border-[var(--brand-blue)] bg-[var(--brand-blue-soft)] px-3 font-body text-[8px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-blue)] transition-colors hover:bg-[var(--brand-blue)] hover:text-white! disabled:cursor-default disabled:border-[var(--success)] disabled:bg-green-50 disabled:text-[var(--success)] disabled:opacity-100 rounded-full"
                    >
                      <Star
                        aria-hidden="true"
                        className={`h-4 w-4 ${
                          isPrimary
                            ? "fill-current"
                            : ""
                        }`}
                        strokeWidth={1.8}
                      />

                      <span>
                        {isPrimary
                          ? isClothing && imageColours[imageUrl] ? "Colour primary" : "Primary Image"
                          : "Make Primary"}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() =>
                        removeImage(
                          imageIndex
                        )
                      }
                      className="inline-flex min-h-10 items-center justify-center gap-2 border border-[var(--sale)] bg-red-50 px-3 font-body text-[8px] font-semibold uppercase tracking-[0.12em] text-[var(--sale)] transition-colors hover:bg-[var(--sale)] hover:text-white! disabled:cursor-not-allowed disabled:opacity-50 rounded-full"
                    >
                      <Trash2
                        aria-hidden="true"
                        className="h-4 w-4"
                        strokeWidth={1.8}
                      />

                      <span>
                        Remove
                      </span>
                    </button>
                  </div>
                </article>
              );
            }
          )}
        </div>
      ) : (
        <div className="mt-4 flex items-start gap-3 border border-[var(--border)] bg-[var(--surface)] p-4 rounded-[24px]">
          <ImagePlus
            aria-hidden="true"
            className="mt-0.5 h-5 w-5 shrink-0 text-[var(--brand-orange-dark)]"
            strokeWidth={1.8}
          />

          <p className="font-body text-xs leading-5 text-[var(--text-muted)]">
            {allowEmpty
              ? "You can add product photos after saving the draft."
              : "No product images have been selected. Upload at least one image."}
          </p>
        </div>
      )}
    </div>
  );
}
