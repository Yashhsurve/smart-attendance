import { redirect } from "next/navigation";
import { getRoleHomePath, getSessionProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function RootPage() {
  const session = await getSessionProfile();

  if (!session) {
    redirect("/login");
  }
  if (!session.profile.is_active) {
    redirect("/login?error=inactive");
  }
  if (session.profile.must_change_password) {
    redirect("/change-password");
  }

  redirect(getRoleHomePath(session.profile.role));
}
