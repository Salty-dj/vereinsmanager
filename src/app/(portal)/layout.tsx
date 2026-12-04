import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { dutyAccess } from "@/lib/duties";
import { roleLabels, can } from "@/lib/roles";
import { PortalShell } from "@/components/portal-shell";
import { logout } from "./konto/actions";
export const dynamic = "force-dynamic";
export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const access = user.mustChangePassword ? null : await dutyAccess(db, user);
  return (
    <PortalShell
      name={user.name}
      role={roleLabels[user.roles[0]] ?? "Ohne Rolle"}
      admin={can(user.roles, "accounts") && !user.mustChangePassword}
      members={!!(access?.club || access?.managed.length)}
      stock={can(user.roles, "stock") && !user.mustChangePassword}
      till={can(user.roles, "till") && !user.mustChangePassword}
      finance={can(user.roles, "finance") && !user.mustChangePassword}
      ready={!user.mustChangePassword}
      logoutAction={logout}
    >
      {children}
    </PortalShell>
  );
}
