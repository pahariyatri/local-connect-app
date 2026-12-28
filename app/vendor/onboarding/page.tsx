"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { toNationalDigits } from "@/utils/validation";
import { toApiUiError } from "@/utils/apiErrors";
import { createVendorApplication, getMyVendor } from "@/services/vendorService";
import { REGIONS } from "@/services/partnershipService";
import { requestOtp } from "@/services/authService";
import { uploadMedia, deleteMedia, validateImage, type UploadedMedia } from "@/services/mediaService";
import { useTouchedFields } from "@/hooks/useTouchedFields";
import { trackVendorApplyStart, trackVendorApplySubmit } from "@/lib/analytics";
import Typography from "../../components/atoms/Typography";
import Button from "../../components/atoms/Button";
import Input from "../../components/atoms/Input";
import Textarea from "../../components/atoms/Textarea";
import FieldError from "../../components/atoms/FieldError";

// ─── Icon system — same inline-stroke-SVG convention used across the app ───

type IconName = "home" | "utensils" | "car" | "mountain" | "check" | "upload" | "file" | "trash" | "user" | "phone" | "mail";

const ICON_PATHS: Record<IconName, React.ReactNode> = {
  home: <><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></>,
  utensils: <><path d="M3 2v7c0 1.1.9 2 2 2s2-.9 2-2V2" /><path d="M7 2v20" /><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" /></>,
  car: <><path d="M14 16H9m10 0h3v-3.15a1 1 0 0 0-.84-.99L16 11l-2.7-3.6a1 1 0 0 0-.8-.4H5.24a2 2 0 0 0-1.8 1.1l-.8 1.63A6 6 0 0 0 2 12.42V16h2" /><circle cx="6.5" cy="16.5" r="2.5" /><circle cx="16.5" cy="16.5" r="2.5" /></>,
  mountain: <path d="m8 3 4 8 5-5 5 15H2L8 3z" />,
  check: <path d="M20 6 9 17l-5-5" />,
  upload: <><path d="M12 3v12" /><path d="m7 8 5-5 5 5" /><path d="M5 21h14" /></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></>,
  trash: <><path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /></>,
  user: <><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>,
  phone: <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />,
  mail: <><path d="m22 6-10 7L2 6" /><path d="M2 6h20v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z" /></>,
};

function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" focusable="false">
      {ICON_PATHS[name]}
    </svg>
  );
}

// ─── Real, backend-supported data only ──────────────────────────────────────
// Vendor.types is a Postgres enum (backend/src/feature/vendor/enums/vendor-type.ts):
// hotel | restaurant | transport | adventure | agency. Not a fetched list, but not
// invented either — this is the actual enum, mirrored 1:1.

type VendorType = "hotel" | "restaurant" | "transport" | "adventure" | "agency";

const CATEGORY_OPTIONS: { id: VendorType; label: string; icon: IconName; hint: string; color: "indigo" | "emerald" | "blue" | "amber" }[] = [
  { id: "hotel", label: "Stay", icon: "home", hint: "Mention room types, amenities and check-in details.", color: "indigo" },
  { id: "adventure", label: "Activities", icon: "mountain", hint: "Mention activity types, duration and group size.", color: "emerald" },
  { id: "transport", label: "Transport", icon: "car", hint: "Mention vehicle types, capacity and the routes you cover.", color: "blue" },
  { id: "restaurant", label: "Food", icon: "utensils", hint: "Mention cuisine, meal types and seating capacity.", color: "amber" },
  { id: "agency", label: "I sell trips", icon: "user", hint: "Mention the trips you sell, where your travelers come from and group sizes.", color: "emerald" },
];

// Matches app/[]/builder/components/ServiceInterestSelector.tsx's palette exactly.
const CATEGORY_COLORS = {
  indigo: { border: "border-indigo-500", shadow: "shadow-indigo-100", bg: "bg-indigo-500" },
  emerald: { border: "border-emerald-500", shadow: "shadow-emerald-100", bg: "bg-emerald-500" },
  blue: { border: "border-blue-500", shadow: "shadow-blue-100", bg: "bg-blue-500" },
  amber: { border: "border-amber-500", shadow: "shadow-amber-100", bg: "bg-amber-500" },
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type DocEntry = UploadedMedia & { label: string; uploading?: boolean };

const TOTAL_STEPS = 5;
const STEP_LABELS = ["Basic info", "Category", "About", "Documents & Payout", "Review"];

type PayoutMethod = "upi" | "bank";

type FieldName =
  | "contactFirstName" | "businessName" | "email" | "types" | "description"
  | "payoutMethod" | "upiId" | "accountHolderName" | "accountNumber" | "ifsc";

// Which fields belong to each step — drives markAllTouched on "Continue" so
// every error on the step surfaces at once, including button-group fields
// (like `types`) that have no blur event to touch them individually.
const STEP_FIELDS: Record<number, FieldName[]> = {
  1: ["contactFirstName", "businessName", "email"],
  2: ["types"],
  3: ["description"],
  4: ["payoutMethod", "upiId", "accountHolderName", "accountNumber", "ifsc"],
  5: [],
};

export default function VendorOnboardingPage() {
  const router = useRouter();
  const { user, authStatus, logout } = useAuth();

  useEffect(() => {
    if (authStatus === "unauthenticated") {
      const redirectTo = `/vendor/onboarding`;
      router.replace(`/auth/login?redirectTo=${encodeURIComponent(redirectTo)}`);
    }
  }, [authStatus, router]);

  const [step, setStep] = useState(1);
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => setIsMounted(true), []);

  // A user who already has a vendor shouldn't see the onboarding form
  // again — send them straight to their dashboard instead.
  const [onboardCheck, setOnboardCheck] = useState<"checking" | "needed" | "redirecting">("checking");
  useEffect(() => {
    if (authStatus !== "authenticated" || user?.phoneVerified !== true) return;
    let cancelled = false;
    (async () => {
      try {
        const existing = await getMyVendor();
        if (cancelled) return;
        if (existing) {
          setOnboardCheck("redirecting");
          router.replace(`/vendor/dashboard`);
        } else {
          setOnboardCheck("needed");
        }
      } catch {
        if (!cancelled) setOnboardCheck("needed");
      }
    })();
    return () => { cancelled = true; };
  }, [authStatus, router, user?.phoneVerified]);

  // Fires once the form is actually shown — not for a user who turns out to
  // already have a vendor record and gets redirected straight to their dashboard.
  useEffect(() => {
    if (onboardCheck === "needed") trackVendorApplyStart();
  }, [onboardCheck]);

  // Step 1 — basic info
  const [contactFirstName, setContactFirstName] = useState("");
  const [contactLastName, setContactLastName] = useState("");
  // The login flow (/auth/name) already asked for the name — prefill it instead of asking twice.
  useEffect(() => {
    const full = (user?.name || "").trim();
    if (!full || full === "User") return;
    const [first, ...rest] = full.split(/\s+/);
    setContactFirstName((cur) => cur || first);
    setContactLastName((cur) => cur || rest.join(" "));
  }, [user?.name]);
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState(user?.email || "");

  // Step 2 — category
  const [types, setTypes] = useState<VendorType[]>([]);
  const [regions, setRegions] = useState<string[]>([]);
  const [website, setWebsite] = useState("");

  // Step 3 — description
  const [description, setDescription] = useState("");

  // Step 4 — documents
  const [documents, setDocuments] = useState<DocEntry[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Step 4 — payout details (Vendor.payoutDetails, jsonb — see create-vendor.dto.ts)
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod | "">("");
  const [upiId, setUpiId] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifsc, setIfsc] = useState("");

  // Submission
  const { touched, markTouched, markAllTouched } = useTouchedFields<FieldName>();
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    if (user?.email && !email) setEmail(user.email);
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const [requestingVerification, setRequestingVerification] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  const handleVerifyPhone = async () => {
    if (!user || requestingVerification) return;
    if (!user.phone) {
      logout();
      const redirectTo = `/vendor/onboarding`;
      router.replace(`/auth/login?redirectTo=${encodeURIComponent(redirectTo)}`);
      return;
    }
    setRequestingVerification(true);
    setVerificationError(null);
    try {
      const challenge = await requestOtp(user.phone);
      const redirectTo = `/vendor/onboarding`;
      router.push(
        `/auth/verify-otp?phone=${encodeURIComponent(user.phone)}&challengeId=${encodeURIComponent(challenge.challengeId)}&resendAfter=${challenge.resendAfterSeconds}&redirectTo=${encodeURIComponent(redirectTo)}`,
      );
    } catch (err) {
      setVerificationError(toApiUiError(err, "We could not send a verification code. Please try again.").message);
    } finally {
      setRequestingVerification(false);
    }
  };

  const agencyOnly = types.length > 0 && types.every((t) => t === "agency");
  const errors = {
    contactFirstName: contactFirstName.trim().length < 1 ? "First name is required." : undefined,
    businessName: businessName.trim().length < 1 ? "Business name is required." : undefined,
    email: email.trim().length > 0 && !EMAIL_RE.test(email) ? "Enter a valid email address." : undefined,
    types: types.length === 0 ? "Select at least one category." : undefined,
    description: description.trim().length < 10 ? "Add a few more words (at least 10 characters)." : undefined,
    // Agents who only sell trips pay vendors rather than receive payouts, so payout details stay optional for them.
    payoutMethod: !payoutMethod && !agencyOnly ? "Choose how you'd like to get paid." : undefined,
    upiId: payoutMethod === "upi" && upiId.trim().length < 3 ? "Enter a valid UPI ID." : undefined,
    accountHolderName: payoutMethod === "bank" && accountHolderName.trim().length < 1 ? "Account holder name is required." : undefined,
    accountNumber: payoutMethod === "bank" && accountNumber.trim().length < 6 ? "Enter a valid account number." : undefined,
    ifsc: payoutMethod === "bank" && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc.trim().toUpperCase()) ? "Enter a valid IFSC code." : undefined,
  };

  const isStepValid = (s: number) => {
    switch (s) {
      case 1: return !errors.contactFirstName && !errors.businessName && !errors.email;
      case 2: return !errors.types;
      case 3: return !errors.description;
      case 4:
        if (errors.payoutMethod) return false;
        if (!payoutMethod) return true;
        return payoutMethod === "upi" ? !errors.upiId : !errors.accountHolderName && !errors.accountNumber && !errors.ifsc;
      case 5: return true;
      default: return false;
    }
  };

  const toggleType = (t: VendorType) => {
    setTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
    // Button groups have no blur event — touch on first interaction so the
    // error can appear/clear reactively as the user (de)selects categories,
    // same as a text field reacting to onBlur.
    markTouched("types");
  };

  const handleNext = () => {
    markAllTouched(STEP_FIELDS[step] ?? []);
    if (!isStepValid(step)) return;
    if (step < TOTAL_STEPS) setStep(step + 1);
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
    else router.back();
  };

  // ─── Documents ─────────────────────────────────────────────────────────

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);
    for (const file of Array.from(files)) {
      const validationError = validateImage(file);
      if (validationError) {
        setUploadError(validationError);
        continue;
      }
      const tempLabel = file.name.replace(/\.[^.]+$/, "");
      const placeholder: DocEntry = { key: `pending-${Date.now()}-${tempLabel}`, url: "", label: tempLabel, uploading: true };
      setDocuments((prev) => [...prev, placeholder]);
      try {
        const uploaded = await uploadMedia(file, "vendor-documents");
        setDocuments((prev) => prev.map((d) => (d.key === placeholder.key ? { ...uploaded, label: tempLabel } : d)));
      } catch {
        setUploadError("Upload failed. Please try that file again.");
        setDocuments((prev) => prev.filter((d) => d.key !== placeholder.key));
      }
    }
  };

  const removeDocument = async (doc: DocEntry) => {
    setDocuments((prev) => prev.filter((d) => d.key !== doc.key));
    if (!doc.uploading && doc.url) {
      try { await deleteMedia(doc.key); } catch { /* already removed from the list either way */ }
    }
  };

  // ─── Submit ────────────────────────────────────────────────────────────

  const handleSubmit = useCallback(async () => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const documentsMap = documents.reduce<Record<string, string>>((acc, d) => {
        if (d.url) acc[d.label || d.key] = d.url;
        return acc;
      }, {});
      const payoutDetails: Record<string, string> =
        payoutMethod === "upi"
          ? { method: "upi", upiId: upiId.trim() }
          : payoutMethod === "bank"
          ? { method: "bank", accountHolderName: accountHolderName.trim(), accountNumber: accountNumber.trim(), ifsc: ifsc.trim().toUpperCase() }
          : {};
      const vendor = await createVendorApplication({
        businessName: businessName.trim(),
        description: description.trim(),
        types,
        ...(regions.length ? { regions } : {}),
        ...(types.includes("agency") && /^https?:\/\/\S+$/i.test(website.trim()) ? { agencyProfile: { website: website.trim() } } : {}),
        contactFirstName: contactFirstName.trim(),
        ...(contactLastName.trim() ? { contactLastName: contactLastName.trim() } : {}),
        ...(email.trim() ? { contactEmail: email.trim() } : {}),
        ...(Object.keys(documentsMap).length > 0 ? { documents: documentsMap } : {}),
        ...(Object.keys(payoutDetails).length > 0 ? { payoutDetails } : {}),
      });
      const vendorId = vendor?.id;
      if (!vendorId) throw new Error("The application was saved but no vendor id was returned.");

      // The refresh-token rotation to pick up the new Role.Vendor JWT claim
      // happens exactly once, on the confirmation page (see its handleContinue)
      // — not here too. A second call in a row hit the backend's reuse
      // detection (single-use refresh tokens: a token used twice is treated
      // as a stolen/replayed token and revokes the whole session), which is
      // what forced travelers into an unnecessary second login right after
      // successfully submitting this form. Don't call token/refresh here.
      try { window.localStorage.setItem("vendorId", vendorId); } catch { /* storage unavailable — non-fatal */ }

      trackVendorApplySubmit(vendorId, businessName.trim());
      router.replace(`/vendor/onboarding/confirmation`);
    } catch (err) {
      const ui = toApiUiError(err, "We could not submit your application. Review the highlighted fields and try again.");
      setSubmitError(ui.message);
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  }, [documents, businessName, description, types, regions, website, contactFirstName, contactLastName, email, payoutMethod, upiId, accountHolderName, accountNumber, ifsc, router]);

  // ─── Step content ──────────────────────────────────────────────────────
  // The step number + title live in the progress indicator (below), so each
  // step only needs a short instruction where the fields alone aren't
  // self-explanatory — no repeated per-step headline.

  const renderStep = () => {
    switch (step) {
      case 1:
        return (
          <div key={step} className="animate-fade-in space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="First name"
                name="contactFirstName"
                value={contactFirstName}
                onChange={(e) => setContactFirstName(e.target.value)}
                onBlur={() => markTouched("contactFirstName")}
                placeholder="e.g. Priya"
                autoFocus
                error={touched.contactFirstName ? errors.contactFirstName : undefined}
              />
              <Input
                label="Last name (optional)"
                name="contactLastName"
                value={contactLastName}
                onChange={(e) => setContactLastName(e.target.value)}
                placeholder="e.g. Sharma"
              />
            </div>
            <Input
              label="Business or provider name"
              name="businessName"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              onBlur={() => markTouched("businessName")}
              placeholder="e.g. Everest Travels"
              error={touched.businessName ? errors.businessName : undefined}
            />
            <div>
              <label htmlFor="phone" className="block text-[10px] font-black text-slate-400 uppercase tracking-widest pl-2 mb-2">Verified mobile number</label>
              <div className="w-full border-2 rounded-2xl flex items-center bg-slate-50/50 border-slate-100/50">
              <span className="pl-5 pr-3 font-black text-slate-400 text-sm select-none border-r border-slate-200 h-6 flex items-center">+91</span>
              <input
                id="phone"
                type="tel"
                value={user?.phone ? toNationalDigits(user.phone) : ""}
                readOnly
                aria-readonly="true"
                className="flex-1 h-full px-4 py-4 bg-transparent border-0 outline-none font-medium text-slate-500 cursor-not-allowed"
              />
              </div>
            </div>
            <Input
              label="Email (optional)"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => markTouched("email")}
              placeholder="you@example.com"
              error={touched.email ? errors.email : undefined}
            />
          </div>
        );
      case 2:
        return (
          <div key={step} className="animate-fade-in">
            <p className="text-xs sm:text-sm text-slate-400 font-medium mb-4">Select every category you offer services in.</p>
            <div className="grid grid-cols-2 gap-4" role="group" aria-label="Vendor category">
              {CATEGORY_OPTIONS.map((opt) => {
                const selected = types.includes(opt.id);
                const colors = CATEGORY_COLORS[opt.color];
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleType(opt.id)}
                    aria-pressed={selected}
                    className={`relative h-32 sm:h-40 rounded-[1.5rem] sm:rounded-[2rem] border-2 transition-all p-4 sm:p-6 text-left flex flex-col justify-end group active:scale-95 overflow-hidden ${
                      selected ? `${colors.border} ${colors.shadow} shadow-xl bg-white` : "border-slate-50 hover:border-slate-200 shadow-md shadow-slate-100/50 bg-white"
                    }`}
                  >
                    <div className={`absolute -right-4 -top-4 w-24 sm:w-28 h-24 sm:h-28 rounded-full blur-2xl sm:blur-3xl opacity-10 transition-all duration-700 ${selected ? `${colors.bg} scale-150` : "bg-slate-200"}`} />
                    <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl flex items-center justify-center mb-2 sm:mb-3 transition-all duration-500 relative z-10 ${
                      selected ? `${colors.bg} text-white shadow-lg rotate-3` : "bg-slate-50 text-slate-400 group-hover:scale-110 group-hover:rotate-6"
                    }`}>
                      {selected ? <Icon name="check" className="w-4 h-4 sm:w-5 sm:h-5" /> : <Icon name={opt.icon} className="w-5 h-5 sm:w-6 sm:h-6" />}
                    </div>
                    <h3 className={`font-black text-sm sm:text-lg transition-colors z-10 leading-tight ${selected ? "text-slate-900" : "text-slate-600"}`}>
                      {opt.label}
                    </h3>
                  </button>
                );
              })}
            </div>
            <div className="mt-3"><FieldError message={touched.types ? errors.types : undefined} /></div>
            <p className="text-xs sm:text-sm text-slate-400 font-medium mt-6 mb-3">Where do you work? (optional)</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Regions">
              {REGIONS.map((r) => {
                const on = regions.includes(r.id);
                return (
                  <button key={r.id} type="button" aria-pressed={on}
                    onClick={() => setRegions((cur) => (on ? cur.filter((x) => x !== r.id) : [...cur, r.id]))}
                    className={`min-h-[40px] px-4 rounded-full text-sm font-semibold border ${on ? "bg-emerald-700 text-white border-emerald-700" : "bg-white text-slate-700 border-slate-300"}`}>
                    {r.label}
                  </button>
                );
              })}
            </div>
            {types.includes("agency") && (
              <div className="mt-6">
                <Input label="Your website (optional)" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" />
              </div>
            )}
          </div>
        );
      case 3: {
        const activeHints = CATEGORY_OPTIONS.filter((c) => types.includes(c.id)).map((c) => c.hint);
        return (
          <div key={step} className="animate-fade-in">
            <div className="p-4 sm:p-6 bg-white rounded-[2rem] shadow-sm border border-slate-100">
              <Textarea
                label="Describe your business"
                name="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onBlur={() => markTouched("description")}
                placeholder="What do you offer, and what makes it worth booking?"
                rows={6}
                className="!bg-transparent !border-0 px-2 py-2 focus:!bg-transparent"
                error={touched.description ? errors.description : undefined}
              />
              {activeHints.length > 0 && !errors.description && (
                <ul className="space-y-1.5 pl-2 mt-4 pt-4 border-t border-slate-50">
                  {activeHints.map((h) => (
                    <li key={h} className="text-xs text-slate-400 flex items-start gap-2">
                      <span className="w-1 h-1 rounded-full bg-slate-300 mt-1.5 flex-shrink-0" />
                      {h}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        );
      }
      case 4:
        return (
          <div key={step} className="animate-fade-in">
            <p className="text-xs sm:text-sm text-slate-400 font-medium mb-4">Documents are optional here — they help us verify you faster.</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              className="hidden"
              onChange={(e) => { handleFilesSelected(e.target.files); e.target.value = ""; }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full border-2 border-dashed border-slate-200 rounded-[2rem] py-10 sm:py-14 flex flex-col items-center gap-3 text-slate-400 hover:border-emerald-300 hover:text-emerald-600 hover:bg-emerald-50/30 transition-colors bg-white"
            >
              <span className="w-14 h-14 rounded-2xl bg-slate-50 flex items-center justify-center">
                <Icon name="upload" className="w-6 h-6" />
              </span>
              <span className="text-xs font-bold uppercase tracking-widest">Upload ID proof or business licence (JPG, PNG, WebP)</span>
            </button>
            {uploadError && <p role="alert" className="text-xs text-red-500 pl-2 mt-3 animate-fade-in">{uploadError}</p>}

            {documents.length > 0 && (
              <ul className="space-y-2 mt-4">
                {documents.map((doc) => (
                  <li key={doc.key} className="flex items-center gap-3 p-4 rounded-2xl border border-slate-100 bg-white shadow-sm animate-fade-in">
                    <span className="w-11 h-11 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center flex-shrink-0 overflow-hidden">
                      {doc.url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={doc.url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <Icon name="file" className="w-4 h-4 text-slate-300" />
                      )}
                    </span>
                    <span className="flex-1 text-sm font-medium text-slate-700 truncate">{doc.label}</span>
                    {doc.uploading ? (
                      <span className="w-4 h-4 border-2 border-slate-200 border-t-slate-500 rounded-full animate-spin flex-shrink-0" />
                    ) : (
                      <button type="button" onClick={() => removeDocument(doc)} aria-label={`Remove ${doc.label}`} className="text-slate-300 hover:text-red-500 transition-colors p-1">
                        <Icon name="trash" className="w-4 h-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-8 pt-6 border-t border-slate-100">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-2 mb-3">How should we pay you? {agencyOnly ? "(optional for agencies)" : "(required)"}</p>
              <div className="grid grid-cols-2 gap-3 mb-4">
                {(["upi", "bank"] as PayoutMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => { setPayoutMethod(m); markTouched("payoutMethod"); }}
                    aria-pressed={payoutMethod === m}
                    className={`h-14 rounded-2xl border-2 text-sm font-bold transition-all active:scale-95 ${
                      payoutMethod === m ? "border-slate-900 bg-slate-900 text-white" : "border-slate-100 bg-slate-50/50 text-slate-600 hover:border-slate-200"
                    }`}
                  >
                    {m === "upi" ? "UPI" : "Bank transfer"}
                  </button>
                ))}
              </div>
              <FieldError message={touched.payoutMethod ? errors.payoutMethod : undefined} />

              {payoutMethod === "upi" && (
                <div className="mt-3 animate-fade-in">
                  <Input
                    label="UPI ID"
                    name="upiId"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    onBlur={() => markTouched("upiId")}
                    placeholder="e.g. yourname@bank"
                    error={touched.upiId ? errors.upiId : undefined}
                  />
                </div>
              )}

              {payoutMethod === "bank" && (
                <div className="mt-3 space-y-4 animate-fade-in">
                  <Input
                    label="Account holder name"
                    name="accountHolderName"
                    value={accountHolderName}
                    onChange={(e) => setAccountHolderName(e.target.value)}
                    onBlur={() => markTouched("accountHolderName")}
                    placeholder="As it appears on your bank account"
                    error={touched.accountHolderName ? errors.accountHolderName : undefined}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <Input
                      label="Account number"
                      name="accountNumber"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
                      onBlur={() => markTouched("accountNumber")}
                      inputMode="numeric"
                      placeholder="0000000000"
                      error={touched.accountNumber ? errors.accountNumber : undefined}
                    />
                    <Input
                      label="IFSC code"
                      name="ifsc"
                      value={ifsc}
                      onChange={(e) => setIfsc(e.target.value.toUpperCase())}
                      onBlur={() => markTouched("ifsc")}
                      placeholder="e.g. HDFC0001234"
                      error={touched.ifsc ? errors.ifsc : undefined}
                    />
                  </div>
                </div>
              )}
              <p className="text-[11px] text-slate-400 mt-3 pl-2">Used only to send your payouts — never shown to travelers.</p>
            </div>
          </div>
        );
      case 5:
        return (
          <div key={step} className="animate-fade-in">
            <div className="rounded-[2rem] border border-slate-100 bg-white shadow-sm divide-y divide-slate-100 overflow-hidden">
              <ReviewRow icon="user" label="Contact" value={contactLastName.trim() ? `${contactFirstName} ${contactLastName}` : contactFirstName} />
              <ReviewRow icon="home" label="Business" value={businessName} />
              <ReviewRow icon="phone" label="Phone" value={user?.phone ? `+91 ${toNationalDigits(user.phone)}` : "—"} />
              {email && <ReviewRow icon="mail" label="Email" value={email} />}
              <ReviewRow
                icon="check"
                label="Categories"
                value={types.map((t) => CATEGORY_OPTIONS.find((c) => c.id === t)?.label || t).join(", ") || "—"}
              />
              <ReviewRow icon="file" label="Documents" value={documents.filter((d) => !d.uploading).length ? `${documents.filter((d) => !d.uploading).length} uploaded` : "None"} />
              <ReviewRow
                icon="check"
                label="Payout"
                value={payoutMethod === "upi" ? `UPI · ${upiId}` : payoutMethod === "bank" ? `Bank · ${accountNumber ? `••••${accountNumber.slice(-4)}` : ""}` : "—"}
              />
            </div>
            <div className="rounded-[2rem] border border-slate-100 bg-white shadow-sm p-5 sm:p-6 mt-4">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5">Description</p>
              <p className="text-sm text-slate-700 leading-relaxed line-clamp-4">{description}</p>
            </div>
            {submitError && (
              <p role="alert" className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg py-2.5 px-3 mt-4 animate-fade-in">{submitError}</p>
            )}
          </div>
        );
      default: return null;
    }
  };

  if (authStatus !== "authenticated" || !user) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-slate-200 border-t-slate-900 rounded-full animate-spin" />
      </div>
    );
  }

  if (user.phoneVerified !== true) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-slate-100 bg-white p-6 shadow-sm sm:p-8">
        <Typography variant="h1" className="text-xl font-black text-slate-900">Verify your phone</Typography>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Vendor applications require a phone number verified through our one-time-code flow.
          {user.phone ? ` We will send a code to ${user.phone}.` : " Sign in with an account that has a phone number to continue."}
        </p>
        {verificationError && <p role="alert" className="mt-4 text-sm text-red-600">{verificationError}</p>}
        <Button
          onClick={handleVerifyPhone}
          disabled={requestingVerification}
          className="mt-6 h-12 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white disabled:opacity-50"
        >
          {requestingVerification ? "Sending code…" : user.phone ? "Verify phone number" : "Sign in with a phone number"}
        </Button>
      </div>
    );
  }

  if (onboardCheck !== "needed") {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-slate-200 border-t-slate-900 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div>
      {/* Small page heading + one-line supporting text — stays constant across every step. */}
      <header className="mb-6 sm:mb-8">
        <Typography variant="h1" className="text-xl sm:text-2xl font-black text-slate-900 leading-tight">
          Join <span className="text-emerald-500">Free.</span>
        </Typography>
        <p className="text-slate-400 font-medium mt-1 text-xs sm:text-sm">5 quick steps to start receiving bookings.</p>
      </header>

      {/* Step progress: "Step N of TOTAL" above a single continuous fill bar. */}
      <div className="mb-6 sm:mb-8">
        <div className="flex items-baseline justify-between mb-2">
          <p className="text-xs sm:text-sm font-semibold text-slate-900">
            Step {step} of {TOTAL_STEPS}
            <span className="ml-2 text-slate-500 font-medium">{STEP_LABELS[step - 1]}</span>
          </p>
          <p className="text-[10px] sm:text-xs font-medium text-slate-400">
            {step === TOTAL_STEPS ? "Last step" : `${TOTAL_STEPS - step} left`}
          </p>
        </div>
        <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-600 rounded-full transition-all duration-500"
            style={{ width: `${(step / TOTAL_STEPS) * 100}%` }}
          />
        </div>
      </div>

      {renderStep()}

      {isMounted && createPortal(
        <div className="builder-footer-safe-area fixed bottom-0 left-0 right-0 px-3 sm:px-6 pt-3 sm:pt-6 bg-white/90 backdrop-blur-xl border-t border-slate-100 z-50">
          <div className="max-w-2xl mx-auto px-2 sm:px-4 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3 sm:gap-4">
              <Button variant="ghost" onClick={handleBack} className="w-fit px-6 sm:px-8 h-12 sm:h-16 rounded-xl sm:rounded-2xl font-semibold text-slate-400 hover:text-slate-900 hover:bg-slate-100 text-sm">
                {step === 1 ? "Exit" : "Back"}
              </Button>
              {step === TOTAL_STEPS ? (
                <Button
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="flex-1 h-12 sm:h-16 rounded-xl sm:rounded-2xl text-base sm:text-lg font-semibold transition-all bg-slate-900 hover:bg-black text-white shadow-2xl active:scale-[0.98] disabled:opacity-50"
                >
                  {submitting ? (
                    <div className="flex items-center justify-center gap-3">
                      <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                      <span className="text-sm">Submitting…</span>
                    </div>
                  ) : "Submit application"}
                </Button>
              ) : (
                <Button
                  onClick={handleNext}
                  disabled={!isStepValid(step)}
                  className="flex-1 h-12 sm:h-16 rounded-xl sm:rounded-2xl text-base sm:text-lg font-semibold transition-all bg-slate-900 hover:bg-black text-white shadow-2xl active:scale-[0.98] disabled:opacity-40"
                >
                  Continue
                </Button>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

function ReviewRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 p-4">
      <span className="w-9 h-9 rounded-xl bg-slate-50 text-slate-400 flex items-center justify-center flex-shrink-0">
        <Icon name={icon} className="w-4 h-4" />
      </span>
      <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest w-24 flex-shrink-0">{label}</span>
      <span className="text-sm font-medium text-slate-900 truncate">{value}</span>
    </div>
  );
}
