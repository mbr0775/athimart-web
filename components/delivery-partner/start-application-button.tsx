"use client";

import { useNavigationRouter as useRouter } from "@/components/navigation/navigation-feedback";

import Link from "@/components/navigation/navigation-link";
import {
  useState,
  useTransition,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  LayoutDashboard,
  LoaderCircle,
  Truck,
} from "lucide-react";

import {
  startDeliveryPartnerApplication,
  type DeliveryPartnerApplicationSummary,
} from "@/app/(store)/delivery-partner/actions";

interface StartApplicationButtonProps {
  initialApplication?:
    | DeliveryPartnerApplicationSummary
    | null;
}

function formatStatus(
  status: string
): string {
  return status
    .replaceAll("_", " ")
    .replace(
      /\b\w/g,
      (character) =>
        character.toUpperCase()
    );
}

export default function StartApplicationButton({
  initialApplication = null,
}: Readonly<StartApplicationButtonProps>) {
  const router = useRouter();
  const [
    isPending,
    startTransition,
  ] = useTransition();

  const [
    application,
    setApplication,
  ] =
    useState<DeliveryPartnerApplicationSummary | null>(
      initialApplication
    );

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  function handleStartApplication() {
    if (isPending) {
      return;
    }

    setErrorMessage("");

    startTransition(async () => {
      const result =
        await startDeliveryPartnerApplication();

      if (!result.success) {
        if (
          result.code ===
          "UNAUTHENTICATED"
        ) {
          router.replace(
            `/auth/login?next=${encodeURIComponent(
              "/delivery-partner"
            )}`
          );

          return;
        }

        setErrorMessage(
          result.message
        );

        return;
      }

      setApplication(
        result.application
      );
    });
  }

  if (application) {
    const canEditApplication = [
      "draft",
      "rejected",
    ].includes(
      application.applicationStatus
    );

    const isUnderReview = [
      "pending",
      "under_review",
    ].includes(
      application.applicationStatus
    );

    const isApproved =
      application.applicationStatus ===
      "approved";

    return (
      <div className="border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 rounded-[24px]">
        <div className="flex items-start gap-4">
          <span
            className={`flex h-12 w-12 shrink-0 items-center justify-center ${
              isApproved
                ? "bg-green-50 text-[var(--success)]"
                : "bg-[var(--brand-blue-soft)] text-[var(--brand-blue)]"
            }`}
          >
            {isApproved ? (
              <CheckCircle2
                aria-hidden="true"
                className="h-6 w-6"
                strokeWidth={1.8}
              />
            ) : (
              <ClipboardList
                aria-hidden="true"
                className="h-6 w-6"
                strokeWidth={1.8}
              />
            )}
          </span>

          <div className="min-w-0">
            <p
              className={`athimart-label ${
                isApproved
                  ? "text-[var(--success)]"
                  : "text-[var(--brand-blue)]"
              }`}
            >
              {isApproved
                ? "Approved delivery partner"
                : "Application started"}
            </p>

            <h2 className="mt-2 font-editorial text-2xl font-light normal-case tracking-[-0.035em] text-[var(--text)]">
              {canEditApplication
                ? "Continue Your Registration"
                : isUnderReview
                  ? "Application Under Review"
                  : isApproved
                    ? "Driver Account Approved"
                    : "Delivery Partner Application"}
            </h2>

            <p className="mt-3 font-body text-sm leading-6 text-[var(--text-muted)]">
              {canEditApplication
                ? "Complete your identity, driving licence, service-area, vehicle and supporting-document information before submitting the application for review."
                : isUnderReview
                  ? "Your application has been submitted and is currently waiting for AthiMart administrator review."
                  : isApproved
                    ? "Your delivery-partner application has been approved. Open your driver dashboard to manage availability, location sharing, vehicle details and delivery activity."
                    : "Your current delivery-partner application status is shown below."}
            </p>
          </div>
        </div>

        <dl className="mt-6 grid gap-5 sm:grid-cols-2">
          <div className="border-b border-r border-[var(--border)] p-4">
            <dt className="athimart-label text-[var(--text-muted)]">
              Application status
            </dt>

            <dd
              className={`mt-2 font-body text-sm font-semibold ${
                isApproved
                  ? "text-[var(--success)]"
                  : "text-[var(--brand-blue)]"
              }`}
            >
              {formatStatus(
                application.applicationStatus
              )}
            </dd>
          </div>

          <div className="border-b border-r border-[var(--border)] p-4">
            <dt className="athimart-label text-[var(--text-muted)]">
              Availability
            </dt>

            <dd className="mt-2 font-body text-sm font-semibold text-[var(--text)]">
              {formatStatus(
                application.availabilityStatus
              )}
            </dd>
          </div>
        </dl>

        {canEditApplication ? (
          <Link
            href="/delivery-partner/register"
            className="mt-6 flex min-h-14 w-full items-center justify-center gap-3 bg-[var(--brand-blue)] px-6 text-center font-body text-[10px] font-semibold uppercase tracking-[0.18em] text-white transition-colors hover:bg-[var(--brand-blue-dark)] rounded-full"
          >
            <Truck
              aria-hidden="true"
              className="h-5 w-5"
              strokeWidth={1.8}
            />

            Continue Registration
          </Link>
        ) : isUnderReview ? (
          <div className="mt-6 flex min-h-14 w-full items-center justify-center gap-3 bg-neutral-400 px-6 text-center font-body text-[10px] font-semibold uppercase tracking-[0.18em] text-white">
            <ClipboardList
              aria-hidden="true"
              className="h-5 w-5"
              strokeWidth={1.8}
            />

            Application Under Review
          </div>
        ) : isApproved ? (
          <Link
            href="/delivery-partner/dashboard"
            className="mt-6 flex min-h-14 w-full items-center justify-center gap-3 bg-[var(--success)] px-6 text-center font-body text-[10px] font-semibold uppercase tracking-[0.18em] text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-green-700 rounded-full"
          >
            <LayoutDashboard
              aria-hidden="true"
              className="h-5 w-5"
              strokeWidth={1.8}
            />

            Open Driver Dashboard
          </Link>
        ) : (
          <div className="mt-6 flex min-h-14 w-full items-center justify-center gap-3 bg-neutral-400 px-6 text-center font-body text-[10px] font-semibold uppercase tracking-[0.18em] text-white">
            <ClipboardList
              aria-hidden="true"
              className="h-5 w-5"
              strokeWidth={1.8}
            />

            {formatStatus(
              application.applicationStatus
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      {errorMessage && (
        <div
          role="alert"
          aria-live="assertive"
          className="mb-4 flex items-start gap-3 border-l-4 border-[var(--sale)] bg-red-50 p-4 text-[var(--sale)]"
        >
          <AlertCircle
            aria-hidden="true"
            className="mt-0.5 h-5 w-5 shrink-0"
            strokeWidth={1.8}
          />

          <p className="font-body text-sm leading-6">
            {errorMessage}
          </p>
        </div>
      )}

      <button
        type="button"
        disabled={isPending}
        onClick={
          handleStartApplication
        }
        className="flex min-h-14 w-full items-center justify-center gap-3 bg-[var(--brand-blue)] px-6 text-center font-body text-[10px] font-semibold uppercase tracking-[0.18em] text-white transition-colors hover:bg-[var(--brand-blue-dark)] disabled:cursor-not-allowed disabled:bg-neutral-400 rounded-full"
      >
        {isPending ? (
          <LoaderCircle
            aria-hidden="true"
            className="h-5 w-5 animate-spin"
            strokeWidth={1.8}
          />
        ) : (
          <Truck
            aria-hidden="true"
            className="h-5 w-5"
            strokeWidth={1.8}
          />
        )}

        {isPending
          ? "Starting Application..."
          : "Start Delivery Partner Application"}
      </button>
    </div>
  );
}