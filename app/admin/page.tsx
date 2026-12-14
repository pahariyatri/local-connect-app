import { redirect } from "next/navigation";

// /admin is kept for old links/bookmarks; the dashboard lives at /admin/dashboard.
export default function AdminIndex() {
  redirect("/admin/dashboard");
}
