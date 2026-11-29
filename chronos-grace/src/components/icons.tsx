import type { SVGProps } from "react";

const base = (p: SVGProps<SVGSVGElement>) => ({
  width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, ...p,
});

export const IconSphere = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="8.5" /><ellipse cx="12" cy="12" rx="8.5" ry="3.2" /><ellipse cx="12" cy="12" rx="3.2" ry="8.5" /></svg>
);
export const IconGalaxy = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M12 12c0-2 2-3.5 4-3s3.5 3 2.5 5.5S14 19 11 18.5 5.5 15 5.5 11.5 8.5 4.5 13 4.5" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /><circle cx="19.5" cy="5" r=".8" fill="currentColor" /></svg>
);
export const IconArmillary = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="8.5" /><ellipse cx="12" cy="12" rx="8.5" ry="3.5" transform="rotate(-30 12 12)" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="1" fill="currentColor" /></svg>
);
export const IconHelix = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M5 20c4 0 10-2 10-4s-8-1.5-8-4 7-2.5 7-4.5S11 5 9.5 4" /><path d="M4 21h16" /></svg>
);
export const IconCircle = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="9" cy="9" r="3" /><circle cx="16.5" cy="10.5" r="2.4" /><path d="M3.5 19c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5" /><path d="M14.5 15.3c.6-.2 1.3-.3 2-.3 2 0 3.6 1.2 4.2 3.5" /></svg>
);
export const IconSettings = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
);
export const IconPlay = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none" /></svg>
);
export const IconStop = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" stroke="none" /></svg>
);
export const IconShare = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M12 15V3.5" /><path d="M7.5 8 12 3.5 16.5 8" /><path d="M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5" /></svg>
);
export const IconClose = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const IconList = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></svg>
);
export const IconTrash = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
);
export const Mark = (p: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 32 32" width={28} height={28} {...p}>
    <defs><radialGradient id="mk" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#FFF8E7" /><stop offset=".4" stopColor="#F5B041" stopOpacity=".8" /><stop offset="1" stopColor="#F5B041" stopOpacity="0" /></radialGradient></defs>
    <circle cx="16" cy="16" r="10" fill="none" stroke="#F5B041" strokeOpacity=".6" strokeWidth="1.2" />
    <ellipse cx="16" cy="16" rx="10" ry="3.6" fill="none" stroke="#F5B041" strokeOpacity=".4" transform="rotate(-24 16 16)" />
    <circle cx="16" cy="16" r="6" fill="url(#mk)" /><circle cx="16" cy="16" r="1.4" fill="#FFF8E7" />
  </svg>
);
