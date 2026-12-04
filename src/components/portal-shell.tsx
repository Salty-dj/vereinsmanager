import { LogOut } from "lucide-react";
import { ClubMark } from "@/components/club-mark";
import { Navigation } from "@/components/navigation";
export function PortalShell({
  name,
  role,
  admin,
  members,
  stock,
  till,
  finance,
  ready,
  logoutAction,
  children,
}: {
  name: string;
  role: string;
  admin: boolean;
  members: boolean;
  stock: boolean;
  till: boolean;
  finance: boolean;
  ready: boolean;
  logoutAction: () => Promise<void>;
  children: React.ReactNode;
}) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toLocaleUpperCase("de");
  return (
    <div className="portal">
      <aside className="sidebar">
        <ClubMark href="/" />
        <Navigation
          admin={admin}
          members={members}
          stock={stock}
          till={till}
          finance={finance}
          ready={ready}
        />
        <div className="sidebar-user">
          <span className="avatar" aria-hidden="true">
            {initials}
          </span>
          <span className="user-names">
            {name}
            <small title={role}>{role}</small>
          </span>
          <form action={logoutAction}>
            <button aria-label="Abmelden" title="Abmelden" className="logout">
              <LogOut size={20} />
            </button>
          </form>
        </div>
      </aside>
      <div className="workspace">
        <main id="main" className="main-content">
          {children}
        </main>
        <footer className="site-footer">
          <span>TSV Denkendorf · Handball</span>
          <span>Gemeinsam für unseren Verein</span>
        </footer>
      </div>
    </div>
  );
}
