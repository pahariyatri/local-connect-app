import { redirect } from "next/navigation";

/**
 * Catch-all for /auth and any unknown /auth/* URL. Without it those URLs hit
 * the root 404: the server renders the 404 inside the full chrome (it does not
 * know the path) while the client sees /auth/* and hides the header, so
 * hydration failed with React error #418. Real auth screens are static
 * siblings (login, verify-otp, pin, name) and win over this catch-all.
 */
export default function AuthIndex(): never {
  redirect("/auth/login");
}
