"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Loading from "@/app/components/atoms/Loading";

// Calendar tab (UX audit H5): the bookings calendar. Today keeps the
// per-day availability; this shows which days have bookings.
export default function VendorCalendarRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace(`/vendor/bookings?view=calendar`);
  }, [router]);

  return <Loading />;
}
