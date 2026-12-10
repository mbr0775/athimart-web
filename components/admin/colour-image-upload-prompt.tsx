"use client";

import { useEffect, useState } from "react";

function PhotoPreview({ file }: { file: File }) {
  const [preview, setPreview] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(file);
    let active = true;
    queueMicrotask(() => { if (active) setPreview(url); });
    return () => { active = false; URL.revokeObjectURL(url); };
  }, [file]);
  // Local upload previews never leave the browser until Upload is selected.
  // eslint-disable-next-line @next/next/no-img-element
  return preview ? <img src={preview} alt={file.name} className="h-28 w-full rounded-lg object-contain" /> : null;
}

export default function ColourImageUploadPrompt({ files, colours, uploading, onUpload, onCancel }: {
  files: File[]; colours: string[]; uploading: boolean;
  onUpload: (assignments: string[]) => void; onCancel: () => void;
}) {
  const [choices, setChoices] = useState<Record<number, string>>({});
  const ready = files.every((_, index) => choices[index] !== undefined && (choices[index] === "" || colours.includes(choices[index])));
  return (
    <fieldset disabled={uploading} className="mt-5 min-w-0 rounded-xl border border-[var(--brand)] bg-[var(--surface)] p-4">
      <legend className="px-2 text-sm font-semibold">Which colour is each photo?</legend>
      <p className="mb-4 text-sm leading-6 text-[var(--text-muted)]">Choose a colour for every photo before uploading. All sizes in that colour will use its photos. Choose All colours for a general photo.</p>
      {!colours.length && <p className="mb-4 text-sm text-[var(--text-muted)]">Add your size and colour variants to see their colours here, or use All colours.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {files.map((file, index) => <label key={`${file.name}-${index}`} className="min-w-0 rounded-lg border border-[var(--border)] p-3 text-sm">
          <PhotoPreview file={file} />
          <span className="my-2 block break-all">{file.name}</span>
          <span className="block font-medium">Colour for photo {index + 1}</span>
          <select aria-label={`Colour for ${file.name}`} value={choices[index] ?? "__choose__"}
            onChange={event => {
              const colour = event.target.value;
              setChoices(current => ({ ...current, [index]: colour }));
            }}
            className="mt-2 min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[var(--text)]">
            <option value="__choose__" disabled>Choose a colour</option>
            <option value="">All colours / general photo</option>
            {colours.map(colour => <option key={colour} value={colour}>{colour}</option>)}
          </select>
        </label>)}
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" disabled={!ready || uploading} onClick={() => onUpload(files.map((_, index) => choices[index]))}
          className="min-h-11 rounded-full bg-[var(--brand)] px-5 text-sm text-[var(--background)] disabled:opacity-50">{uploading ? "Uploading…" : "Upload assigned photos"}</button>
        <button type="button" disabled={uploading} onClick={onCancel} className="min-h-11 rounded-full border border-[var(--border)] px-5 text-sm">Cancel selection</button>
      </div>
    </fieldset>
  );
}
