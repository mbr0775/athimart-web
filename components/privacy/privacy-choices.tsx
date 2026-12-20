"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { saveAnalyticsConsent, clearAnalyticsCookies, disableAnalytics,
  readAnalyticsConsent, subscribeToConsent, type AnalyticsChoice } from "@/lib/legal/analytics-consent";

export function PrivacyChoices({ analyticsId }: { analyticsId: string }) {
  const choice = useSyncExternalStore(subscribeToConsent, readAnalyticsConsent, () => null);
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const legalPage = ["/privacy", "/terms", "/account-deletion"].includes(pathname);
  const shouldOpen = editing || (Boolean(analyticsId) && !choice && !legalPage);

  useEffect(() => {
    if (shouldOpen) dialog.current?.showModal();
    else dialog.current?.close();
  }, [shouldOpen]);

  // Revocation in another tab must also stop a script already loaded here.
  useEffect(() => {
    disableAnalytics(analyticsId, choice !== "accepted");
    if (choice !== "accepted") clearAnalyticsCookies();
  }, [analyticsId, choice]);

  function save(next: AnalyticsChoice) {
    const reload = choice === "accepted" && next === "rejected";
    disableAnalytics(analyticsId, next !== "accepted");
    if (next !== "accepted") clearAnalyticsCookies();
    if (!saveAnalyticsConsent(next)) {
      disableAnalytics(analyticsId, true);
      clearAnalyticsCookies();
      setEditing(true);
      setError("Your browser could not save this choice. Optional analytics will stay off.");
      return;
    }
    setEditing(false);
    setError("");
    if (reload) window.location.reload();
  }

  const buttonClass = "min-h-11 rounded-xl border border-[#454d36] px-4 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#454d36]";
  return (
    <>
      <button type="button" onClick={() => setEditing(true)}
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] left-3 z-40 min-h-11 rounded-full border border-[#dcdccc] bg-[#fffaf0] px-4 text-xs font-medium text-[#454d36] shadow-sm">
        Privacy choices
      </button>
      <dialog ref={dialog} aria-labelledby="privacy-choice-title" aria-describedby="privacy-choice-description"
        onCancel={(event) => { if (!choice) event.preventDefault(); else setEditing(false); }}
        className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-[#dcdccc] bg-[#fffaf0] p-6 text-[#2c3325] shadow-xl backdrop:bg-black/30">
        <h2 id="privacy-choice-title" className="font-serif text-2xl">Your privacy choices</h2>
        <p id="privacy-choice-description" className="mt-3 text-sm leading-6">
          Essential storage keeps you signed in and remembers your preferences. With your permission,
          we also use Google Analytics to understand how people use AthiMart. Optional analytics stays
          off unless you accept. You can change your choice at any time.
        </p>
        <a href="/privacy" className="mt-3 inline-block text-sm underline underline-offset-4">Read our Privacy Policy</a>
        {!analyticsId && <p className="mt-3 text-sm">Optional analytics is currently disabled.</p>}
        {choice === "accepted" && <p className="mt-3 text-sm">Turning analytics off reloads this page. Save any unfinished work first.</p>}
        {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button type="button" onClick={() => save("rejected")} className={`${buttonClass} flex-1`}>
            {choice === "accepted" ? "Turn off and reload" : "Reject optional"}
          </button>
          {analyticsId && <button type="button" onClick={() => save("accepted")} className={`${buttonClass} flex-1`}>Accept analytics</button>}
        </div>
        {choice && <button type="button" onClick={() => setEditing(false)} className="mt-4 min-h-11 w-full text-sm underline">Keep current choice</button>}
      </dialog>
    </>
  );
}
