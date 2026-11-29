import Link from "next/link";
import { Github } from "lucide-react";
import Logo from "./Logo";

const TEAM = ["Bahawal Khan", "Liaqat Fareed", "Ali Farooq", "Zeeshan Arif"];

export default function Footer() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo />
          <p className="mt-4 max-w-md text-sm leading-relaxed text-mute">
            BankPulse ranks bank customers by how likely they are to subscribe to a term deposit, and explains every score in plain language, so call teams spend their time where it matters.
          </p>
          <div className="mt-5 flex gap-2">
            <a aria-label="GitHub repository" href="https://github.com/bahawal-khan/bankpulse-ml-project" target="_blank" rel="noreferrer" className="grid h-10 w-10 place-items-center rounded-xl border border-line transition hover:border-brand/50 hover:bg-surface2"><Github size={18} /></a>
          </div>
        </div>
        <div>
          <h4 className="text-sm font-semibold">Product</h4>
          <ul className="mt-4 space-y-2.5 text-sm text-mute">
            <li><a className="hover:text-ink" href="#solution">Solution</a></li>
            <li><a className="hover:text-ink" href="#features">Features</a></li>
            <li><a className="hover:text-ink" href="#trust">Trust &amp; fairness</a></li>
            <li><Link className="hover:text-ink" href="/login">Log in</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="text-sm font-semibold">Project team</h4>
          <ul className="mt-4 space-y-2.5 text-sm text-mute">{TEAM.map((t) => <li key={t}>{t}</li>)}</ul>
          <p className="mt-4 text-xs text-mute">CS-13410 Machine Learning<br />Instructor: Muhammad Salman Ali</p>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-mute sm:flex-row sm:px-6">
          <span>© {new Date().getFullYear()} BankPulse. An academic project built on the public UCI Bank Marketing dataset.</span>
          <span>Scores support human decisions. They never replace them.</span>
        </div>
      </div>
    </footer>
  );
}
