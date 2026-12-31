import { ReactNode } from "react";

// The shared site Header (RouteChrome) is the only top bar; this route used
// to add its own fixed "← BOOKINGS" bar (UX audit M7).
export default function BookingLayout({ children }: { children: ReactNode }) {
  return <main>{children}</main>;
}
