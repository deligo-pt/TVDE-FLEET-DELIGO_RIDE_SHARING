/**
 * Public website links (fleet_doc.md §7.0). `/onboarding` shows a
 * placeholder until P6 builds sign-up.
 */
export const PUBLIC_NAV = [
  { href: "/", key: "home" },
  { href: "/about-us", key: "about" },
  { href: "/learn-more", key: "learnMore" },
  { href: "/cities", key: "cities" },
  { href: "/contact-us", key: "contact" },
] as const;

export const LEGAL_LINKS = [
  { href: "/security", key: "security" },
  { href: "/privacy-policy", key: "privacy" },
  { href: "/terms-of-service", key: "terms" },
  { href: "/cookies-policy", key: "cookies" },
] as const;

export const LOGIN_HREF = "/login";
export const SIGNUP_HREF = "/onboarding";

/** DeliGo's public contacts (same as the food fleet site). */
export const CONTACT = {
  email: "contact@deligo.pt",
  phones: [
    { label: "+351 920 136 680", tel: "+351920136680" },
    { label: "+351 217 570 184", tel: "+351217570184" },
  ],
  complaintsBook: "https://www.livroreclamacoes.pt/Inicio/",
  social: [
    { name: "Facebook", href: "https://www.facebook.com/deligoeu/" },
    { name: "Instagram", href: "https://www.instagram.com/deligo.pt" },
    { name: "LinkedIn", href: "https://www.linkedin.com/in/deligopt" },
    { name: "YouTube", href: "https://www.youtube.com/@DeliGoPT" },
  ],
} as const;
