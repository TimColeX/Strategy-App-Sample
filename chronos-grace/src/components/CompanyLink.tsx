import { COMPANY, COMPANY_URL } from "../lib/monetization";

/** "RADARLADE Solutions", linking to radarlade.com (opens outside the app). */
export function CompanyLink() {
  return (
    <a href={COMPANY_URL} target="_blank" rel="noopener" className="underline decoration-white/25 underline-offset-2 hover:text-slate-300">
      {COMPANY}
    </a>
  );
}
