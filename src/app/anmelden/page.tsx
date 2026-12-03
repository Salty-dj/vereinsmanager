import { redirect } from "next/navigation";
import { CalendarDays, ShieldCheck, Users, Utensils } from "lucide-react";
import { currentUser } from "@/lib/auth";
import { ClubMark } from "@/components/club-mark";
import { LoginForm } from "@/components/forms";
export const dynamic = "force-dynamic";
export const metadata = { title: "Anmelden" };
export default async function Login() {
  if (await currentUser()) redirect("/");
  return (
    <main id="main" className="login-page">
      <section className="login-story">
        <ClubMark />
        <div className="login-story-text">
          <h1>
            <span>Unser Verein.</span> <span>Unser Team.</span>{" "}
            <span>Alles im Blick.</span>
          </h1>
          <p>Ein gemeinsamer Ort für die Organisation hinter dem Spielfeld.</p>
        </div>
        <ul className="story-modules">
          <li>
            <CalendarDays size={20} aria-hidden="true" /> Dienste ansehen und
            eintragen
          </li>
          <li>
            <Utensils size={20} aria-hidden="true" /> Hallenbewirtung planen
          </li>
          <li>
            <Users size={20} aria-hidden="true" /> Mitglieder und Mannschaften
          </li>
        </ul>
      </section>
      <section className="login-panel">
        <div className="login-card">
          <h2>Anmelden</h2>
          <p className="login-description">
            Melde dich mit deinem persönlichen Zugang an.
          </p>
          <LoginForm />
          <p className="security-note">
            <ShieldCheck size={20} aria-hidden="true" />
            Persönlicher Zugang mit klaren Berechtigungen. Keine öffentlichen
            Mitgliederlisten.
          </p>
        </div>
      </section>
    </main>
  );
}
