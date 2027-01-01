import { Clock, Globe, Webhook, Zap } from "lucide-react";

type Props = {
  slug: string;
  className?: string;
};

/** Renders each integration's recognizable original brand icon (supports both catalog slugs and connection providers). */
export function IntegrationIcon({ slug = "", className = "size-8" }: Props) {
  const key = (slug ?? "").replace(/_/g, "-");

  switch (key) {
    case "scheduled":
      return (
        <span className={`inline-flex shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500 ${className}`}>
          <Clock className="size-4" />
        </span>
      );

    case "webhook":
      return (
        <span className={`inline-flex shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400 ${className}`}>
          <Webhook className="size-4" />
        </span>
      );

    case "growth-agent":
      return (
        <span className={`inline-flex shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500 ${className}`}>
          <Zap className="size-4" />
        </span>
      );

    case "web":
      return (
        <span className={`inline-flex shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400 ${className}`}>
          <Globe className="size-5" />
        </span>
      );

    case "canva":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id="canva-g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#00C4CC" />
              <stop offset="55%" stopColor="#3D6DF2" />
              <stop offset="100%" stopColor="#7D2AE8" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="15" fill="url(#canva-g)" />
          <path
            d="M20.4 18.9c-.9 1.5-2.3 2.4-4 2.4-2.4 0-3.9-1.9-3.9-4.7 0-3.4 2-6 4.7-6 1.5 0 2.5.7 2.5 1.8 0 .8-.5 1.4-1.2 1.4-.6 0-.9-.4-.9-.9 0-.3.1-.5.3-.7-.2-.2-.5-.3-.9-.3-1.4 0-2.6 1.8-2.6 4.4 0 2.1.9 3.4 2.3 3.4 1.1 0 2-.7 2.7-1.8l1 .9z"
            fill="#fff"
          />
        </svg>
      );

    case "figma":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#1E1E1E" />
          <path d="M12.5 16a3 3 0 0 1 3-3h3v6h-3a3 3 0 0 1-3-3z" fill="#A259FF" />
          <path d="M12.5 22a3 3 0 0 1 3-3h3v3a3 3 0 1 1-6 0z" fill="#0ACF83" />
          <path d="M18.5 7v6h3a3 3 0 1 0 0-6h-3z" fill="#FF7262" />
          <path d="M12.5 10a3 3 0 0 1 3-3h3v6h-3a3 3 0 0 1-3-3z" fill="#F24E1E" />
          <circle cx="21.5" cy="16" r="3" fill="#1ABCFE" />
        </svg>
      );

    case "notion":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#fff" />
          <path
            d="M8.2 9.4l1.2.1 10.6-.8c.7 0 1 .2 1.4.6l2.4 1.7c.2.2.3.4.3.7v12.1c0 .6-.2 1-.9 1.1l-11.5.7c-.6 0-1-.2-1.4-.6l-2.1-2.6c-.3-.4-.4-.7-.4-1.2V10.4c0-.6.2-.9.4-1zm3.4 3.5v8.8l1.6-.1v-5.7l4.2 5.4 1.7-.1v-8.8l-1.5.1v5.3l-4-5.1-2 .2z"
            fill="#111"
          />
        </svg>
      );

    case "trello":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#0079BF" />
          <rect x="6.5" y="6.5" width="8" height="17" rx="1.8" fill="#fff" />
          <rect x="17.5" y="6.5" width="8" height="11" rx="1.8" fill="#fff" />
        </svg>
      );

    case "github":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#181717" />
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M16 6.5a9.5 9.5 0 0 0-3 18.5c.48.09.65-.2.65-.46v-1.6c-2.65.58-3.2-1.28-3.2-1.28-.43-1.1-1.06-1.4-1.06-1.4-.86-.6.07-.58.07-.58.96.07 1.46.98 1.46.98.85 1.46 2.23 1.04 2.77.8.09-.62.33-1.04.6-1.28-2.11-.24-4.33-1.06-4.33-4.7 0-1.04.37-1.89.98-2.55-.1-.24-.42-1.21.09-2.52 0 0 .8-.26 2.62.97a9.1 9.1 0 0 1 4.76 0c1.82-1.23 2.62-.97 2.62-.97.51 1.31.19 2.28.09 2.52.61.66.98 1.51.98 2.55 0 3.65-2.22 4.46-4.34 4.69.34.3.64.88.64 1.77v2.62c0 .26.17.56.66.46A9.5 9.5 0 0 0 16 6.5z"
            fill="#fff"
          />
        </svg>
      );

    case "google-docs":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M8 4h11l6 6v18a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="#4285F4" />
          <path d="M19 4l6 6h-6V4z" fill="#A1C2FA" />
          <rect x="10" y="14" width="11" height="2" rx="1" fill="#fff" />
          <rect x="10" y="18.5" width="11" height="2" rx="1" fill="#fff" />
          <rect x="10" y="23" width="7" height="2" rx="1" fill="#fff" />
        </svg>
      );

    case "google-drive":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M11.5 6h9l7.5 13h-9L11.5 6z" fill="#FBBC04" />
          <path d="M4 19l4.5 7.5h15L28 19H4z" fill="#4285F4" />
          <path d="M11.5 6L4 19l4.5 7.5 7.5-13L11.5 6z" fill="#0F9D58" />
        </svg>
      );

    case "google-sheets":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <path d="M8 4h11l6 6v18a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="#0F9D58" />
          <path d="M19 4l6 6h-6V4z" fill="#87CEAC" />
          <rect x="10" y="14" width="11" height="10" rx="1" fill="none" stroke="#fff" strokeWidth="1.6" />
          <line x1="10" y1="19" x2="21" y2="19" stroke="#fff" strokeWidth="1.6" />
          <line x1="15.5" y1="14" x2="15.5" y2="24" stroke="#fff" strokeWidth="1.6" />
        </svg>
      );

    case "gmail":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#fff" />
          <path d="M5 10.5V23a1.5 1.5 0 0 0 1.5 1.5H9V14l7 5.2L23 14v10.5h2.5A1.5 1.5 0 0 0 27 23V10.5L16 18.7 5 10.5z" fill="#EA4335" />
          <path d="M5 10.5V23a1.5 1.5 0 0 0 1.5 1.5H9V14l-4-3.5z" fill="#4285F4" />
          <path d="M27 10.5V23a1.5 1.5 0 0 1-1.5 1.5H23V14l4-3.5z" fill="#34A853" />
          <path d="M23 14l4-3.5A2 2 0 0 0 23.8 8L16 13.8 8.2 8A2 2 0 0 0 5 10.5L9 14l7 5.2L23 14z" fill="#FBBC04" />
        </svg>
      );

    case "google-calendar":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect x="5" y="5" width="22" height="22" rx="4" fill="#fff" />
          <path d="M5 9a4 4 0 0 1 4-4h14a4 4 0 0 1 4 4v3H5V9z" fill="#4285F4" />
          <path d="M22 27h1a4 4 0 0 0 4-4v-1h-5v5z" fill="#EA4335" />
          <path d="M5 22v1a4 4 0 0 0 4 4h1v-5H5z" fill="#34A853" />
          <text x="16" y="21.5" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1A73E8">
            31
          </text>
        </svg>
      );

    case "google-analytics":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#fff" />
          <rect x="20" y="6" width="5" height="20" rx="2.5" fill="#F9AB00" />
          <rect x="13.5" y="13" width="5" height="13" rx="2.5" fill="#E37400" />
          <circle cx="9.5" cy="23.5" r="2.5" fill="#E37400" />
        </svg>
      );

    case "linkedin":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#0A66C2" />
          <circle cx="10" cy="10.2" r="2.1" fill="#fff" />
          <rect x="8.2" y="14" width="3.6" height="11" rx="0.6" fill="#fff" />
          <path
            d="M14.5 14h3.4v1.6h.05c.48-.9 1.64-1.85 3.38-1.85 3.62 0 4.29 2.38 4.29 5.48V25h-3.6v-5.1c0-1.22-.02-2.79-1.7-2.79-1.7 0-1.96 1.33-1.96 2.7V25H14.5V14z"
            fill="#fff"
          />
        </svg>
      );

    case "outlook":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#0078D4" />
          <rect x="12" y="9" width="14" height="14" rx="2" fill="#28A8EA" />
          <rect x="6" y="10" width="12" height="12" rx="2" fill="#0364B8" />
          <circle cx="12" cy="16" r="3.2" fill="none" stroke="#fff" strokeWidth="1.8" />
        </svg>
      );

    case "cloudflare":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#1B1B1D" />
          <path
            d="M22.2 21.5H9.6a3.4 3.4 0 0 1-.4-6.78 5.2 5.2 0 0 1 9.9-1.56 3.9 3.9 0 0 1 3.1 8.34z"
            fill="#F38020"
          />
          <path d="M23.5 16.5a3.1 3.1 0 0 1 0 5h-3.8l1.2-5h2.6z" fill="#FAAE40" />
        </svg>
      );

    case "paypal":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#fff" />
          <path
            d="M11.6 7h6.6c3.1 0 4.9 1.6 4.4 4.5-.6 3.5-3 5.2-6.3 5.2h-2.1l-.9 5.3H9.5L11.6 7z"
            fill="#003087"
          />
          <path
            d="M14.3 11.8h5.5c2.5 0 4 1.3 3.6 3.7-.5 2.9-2.5 4.3-5.2 4.3h-1.7l-.8 4.7h-3.3l1.9-12.7z"
            fill="#0079C1"
          />
        </svg>
      );

    case "teams":
    case "microsoft-teams":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#4B53BC" />
          <circle cx="22.5" cy="10.5" r="2.5" fill="#7B83EB" />
          <rect x="19" y="14" width="7" height="8.5" rx="2" fill="#7B83EB" />
          <rect x="6" y="10" width="13" height="13" rx="2.2" fill="#5059C9" />
          <path d="M9.5 14h6v1.6h-2.1V20h-1.8v-4.4H9.5V14z" fill="#fff" />
        </svg>
      );

    case "discord":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#5865F2" />
          <path
            d="M22.5 10.2a13 13 0 0 0-3.2-1l-.4.8a12 12 0 0 0-5.8 0l-.4-.8a13 13 0 0 0-3.2 1C7.4 13.3 6.9 16.3 7.1 19.3a13.2 13.2 0 0 0 4 2l.8-1.4a8.6 8.6 0 0 1-1.3-.6l.3-.3a9.3 9.3 0 0 0 10.2 0l.3.3c-.4.2-.8.4-1.3.6l.8 1.4a13.2 13.2 0 0 0 4-2c.3-3.5-.5-6.5-2.4-9.1zM13.1 17.5c-.8 0-1.4-.7-1.4-1.6 0-.9.6-1.6 1.4-1.6.8 0 1.4.7 1.4 1.6 0 .9-.6 1.6-1.4 1.6zm5.8 0c-.8 0-1.4-.7-1.4-1.6 0-.9.6-1.6 1.4-1.6.8 0 1.4.7 1.4 1.6 0 .9-.6 1.6-1.4 1.6z"
            fill="#fff"
          />
        </svg>
      );

    case "slack":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#fff" />
          <rect x="6" y="13" width="7" height="3" rx="1.5" fill="#E01E5A" />
          <rect x="10" y="17" width="3" height="7" rx="1.5" fill="#E01E5A" />
          <rect x="13" y="6" width="3" height="7" rx="1.5" fill="#36C5F0" />
          <rect x="6" y="9" width="7" height="3" rx="1.5" fill="#36C5F0" />
          <rect x="19" y="13" width="7" height="3" rx="1.5" fill="#2EB67D" />
          <rect x="17" y="6" width="3" height="7" rx="1.5" fill="#2EB67D" />
          <rect x="17" y="19" width="3" height="7" rx="1.5" fill="#ECB22E" />
          <rect x="19" y="17" width="7" height="3" rx="1.5" fill="#ECB22E" />
        </svg>
      );

    case "linear":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#222326" />
          <circle cx="16" cy="16" r="9" fill="#5E6AD2" />
          <path d="M8.5 18.5l5 5M7.5 14.5l10 10M9.8 11l11.2 11.2" stroke="#222326" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case "jira":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#fff" />
          <path d="M24.5 7.5H15a4 4 0 0 0 4 4h1.5v1.5a4 4 0 0 0 4 4V7.5z" fill="#2684FF" />
          <path d="M19.8 12.2h-9.5a4 4 0 0 0 4 4h1.5v1.5a4 4 0 0 0 4 4v-9.5z" fill="#0052CC" />
          <path d="M15 17H5.5a4 4 0 0 0 4 4H11v1.5a4 4 0 0 0 4 4V17z" fill="#2684FF" />
        </svg>
      );

    case "hubspot":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#FF7A59" />
          <circle cx="17" cy="17" r="4.2" fill="none" stroke="#fff" strokeWidth="2.2" />
          <line x1="17" y1="9" x2="17" y2="12.8" stroke="#fff" strokeWidth="2" />
          <circle cx="17" cy="8.5" r="1.8" fill="#fff" />
          <line x1="20.6" y1="14.5" x2="23.8" y2="12" stroke="#fff" strokeWidth="2" />
          <circle cx="24.2" cy="11.6" r="1.8" fill="#fff" />
          <line x1="13.5" y1="19.5" x2="10.2" y2="22.2" stroke="#fff" strokeWidth="2" />
          <circle cx="9.8" cy="22.6" r="1.8" fill="#fff" />
        </svg>
      );

    case "salesforce":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#00A1E0" />
          <path
            d="M13 11.5a4.5 4.5 0 0 1 7.6 1.2 3.8 3.8 0 0 1 4.4 3.7 3.9 3.9 0 0 1-3.9 3.9H10.5a3.5 3.5 0 0 1-.8-6.9A4.5 4.5 0 0 1 13 11.5z"
            fill="#fff"
          />
        </svg>
      );

    case "stripe":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#635BFF" />
          <path
            d="M15.4 13.2c0-.9.7-1.3 1.9-1.3 1.7 0 3.8.5 5.4 1.4V9c-1.8-.7-3.6-1-5.4-1-4.4 0-7.3 2.3-7.3 6.1 0 5.9 8.2 5 8.2 7.5 0 1-.9 1.4-2.1 1.4-1.8 0-4.2-.8-6-1.8v4.3c2 .9 4.1 1.3 6 1.3 4.5 0 7.6-2.2 7.6-6.1 0-6.4-8.3-5.2-8.3-7.5z"
            fill="#fff"
          />
        </svg>
      );

    case "zendesk":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#03363D" />
          <path d="M7 9h8l-8 9V9zM17 23h8l-8-9v9z" fill="#fff" />
          <circle cx="11" cy="21" r="2.8" fill="#fff" />
          <circle cx="21" cy="11" r="2.8" fill="#fff" />
        </svg>
      );

    case "asana":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#fff" />
          <circle cx="16" cy="10.2" r="3.7" fill="#F06A6A" />
          <circle cx="10.4" cy="20.2" r="3.7" fill="#F06A6A" />
          <circle cx="21.6" cy="20.2" r="3.7" fill="#F06A6A" />
        </svg>
      );

    case "whatsapp":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#25D366" />
          <path
            d="M16 6.5a9.3 9.3 0 0 0-8 14.1L7 25.5l5-1.3a9.3 9.3 0 1 0 4-17.7zm5.1 13.1c-.2.6-1.2 1.1-1.7 1.2-.5.1-1 .1-1.7-.1-.4-.1-.9-.3-1.6-.6-2.8-1.2-4.6-4.1-4.8-4.3-.1-.2-1.1-1.5-1.1-2.8 0-1.3.7-2 1-2.3.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5.2.6.8 1.9.8 2.1.1.2.1.3 0 .5-.1.2-.2.3-.3.5l-.4.5c-.2.2-.3.4-.1.7.2.3.8 1.4 1.8 2.2 1.2 1.1 2.2 1.4 2.6 1.6.3.1.5.1.7-.1.2-.2.8-1 1-1.3.2-.3.4-.3.7-.2.3.1 1.7.8 2 .9.3.2.5.2.6.4.1.2.1.8-.1 1.4z"
            fill="#fff"
          />
        </svg>
      );

    case "instagram":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id="ig-g" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#FEDA75" />
              <stop offset="30%" stopColor="#FA7E1E" />
              <stop offset="65%" stopColor="#D62976" />
              <stop offset="100%" stopColor="#4F5BD5" />
            </linearGradient>
          </defs>
          <rect width="32" height="32" rx="7" fill="url(#ig-g)" />
          <rect x="7" y="7" width="18" height="18" rx="5" fill="none" stroke="#fff" strokeWidth="2.1" />
          <circle cx="16" cy="16" r="4.2" fill="none" stroke="#fff" strokeWidth="2.1" />
          <circle cx="21.2" cy="10.8" r="1.3" fill="#fff" />
        </svg>
      );

    case "facebook-messenger":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id="fbm-g" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#0099FF" />
              <stop offset="55%" stopColor="#A033FF" />
              <stop offset="100%" stopColor="#FF5280" />
            </linearGradient>
          </defs>
          <rect width="32" height="32" rx="7" fill="#fff" />
          <path
            d="M16 5.5c-5.9 0-10.5 4.3-10.5 9.9 0 3 1.4 5.7 3.7 7.5v3.6l3.4-1.9c1.1.3 2.2.5 3.4.5 5.9 0 10.5-4.3 10.5-9.8S21.9 5.5 16 5.5zm1.1 13.2l-2.7-2.8-5.1 2.8 5.6-6 2.7 2.8 5.1-2.8-5.6 6z"
            fill="url(#fbm-g)"
          />
        </svg>
      );

    case "tiktok":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#0F0F10" />
          <path
            d="M21.2 10.5a4.6 4.6 0 0 1-3.1-3.4V6.5h-2.9v13.2a2.6 2.6 0 1 1-1.9-2.5v-3a5.6 5.6 0 1 0 4.8 5.5v-6.7a7.4 7.4 0 0 0 4.2 1.3v-2.9a4.4 4.4 0 0 1-1.1-.9z"
            fill="#25F4EE"
            transform="translate(-0.8,-0.5)"
          />
          <path
            d="M21.2 10.5a4.6 4.6 0 0 1-3.1-3.4V6.5h-2.9v13.2a2.6 2.6 0 1 1-1.9-2.5v-3a5.6 5.6 0 1 0 4.8 5.5v-6.7a7.4 7.4 0 0 0 4.2 1.3v-2.9a4.4 4.4 0 0 1-1.1-.9z"
            fill="#FE2C55"
            transform="translate(0.7,0.5)"
          />
          <path
            d="M21.2 10.5a4.6 4.6 0 0 1-3.1-3.4V6.5h-2.9v13.2a2.6 2.6 0 1 1-1.9-2.5v-3a5.6 5.6 0 1 0 4.8 5.5v-6.7a7.4 7.4 0 0 0 4.2 1.3v-2.9a4.4 4.4 0 0 1-1.1-.9z"
            fill="#fff"
          />
        </svg>
      );

    case "telegram":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#229ED9" />
          <path
            d="M23.1 10.1l-2.5 12c-.2.9-.7 1.1-1.4.7l-3.9-2.9-1.9 1.8c-.2.2-.4.4-.8.4l.3-4 7.2-6.5c.3-.3-.1-.4-.5-.2l-8.9 5.6-3.8-1.2c-.8-.3-.8-.8.2-1.2l14.9-5.8c.7-.2 1.3.2 1.1 1.3z"
            fill="#fff"
          />
        </svg>
      );

    case "line":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#06C755" />
          <path
            d="M25.5 14.8c0-4.2-4.3-7.6-9.5-7.6s-9.5 3.4-9.5 7.6c0 3.8 3.4 6.9 7.9 7.5.3.1.7.2.8.5.1.3.1.7 0 1l-.1.8c0 .2-.2.9.8.5s5.3-3.1 7.2-5.3c1.4-1.5 2.4-3.2 2.4-5z"
            fill="#fff"
          />
          <text x="16" y="17.2" textAnchor="middle" fontSize="6.4" fontWeight="800" fill="#06C755">
            LINE
          </text>
        </svg>
      );

    case "website-chat":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#2563EB" />
          <path
            d="M7 9.5A2.5 2.5 0 0 1 9.5 7h13A2.5 2.5 0 0 1 25 9.5v9a2.5 2.5 0 0 1-2.5 2.5H14l-4.5 4V21H9.5A2.5 2.5 0 0 1 7 18.5v-9z"
            fill="#fff"
          />
          <circle cx="12" cy="14" r="1.4" fill="#2563EB" />
          <circle cx="16" cy="14" r="1.4" fill="#2563EB" />
          <circle cx="20" cy="14" r="1.4" fill="#2563EB" />
        </svg>
      );

    case "email-inbox":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#4F46E5" />
          <rect x="6" y="9" width="20" height="14" rx="2.5" fill="#fff" />
          <path d="M7 10l9 6.5L25 10" fill="none" stroke="#4F46E5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case "sms-voice":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#10B981" />
          <path
            d="M11.6 7.5h2.2c.5 0 .9.3 1 .8l.6 2.8c.1.4-.1.9-.4 1.2l-1.4 1.2a10.2 10.2 0 0 0 5 5l1.2-1.4c.3-.3.8-.5 1.2-.4l2.8.6c.5.1.8.5.8 1v2.2c0 .8-.7 1.5-1.5 1.5A14.6 14.6 0 0 1 10.1 9c0-.8.7-1.5 1.5-1.5z"
            fill="#fff"
          />
        </svg>
      );

    case "google-chat":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#fff" />
          <path d="M8 8.5A2.5 2.5 0 0 1 10.5 6h11A2.5 2.5 0 0 1 24 8.5v9a2.5 2.5 0 0 1-2.5 2.5H13l-5 5V8.5z" fill="#00AC47" />
          <path d="M10.5 10.5h10v6h-7.5l-2.5 2.5v-8.5z" fill="#00832D" />
          <path d="M12.5 11.5h7a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z" fill="#5BB974" />
        </svg>
      );

    case "x":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#09090B" />
          <path
            d="M17.8 14.5L24.4 7h-1.6l-5.7 6.5L12.6 7H7.3l6.9 9.8L7.3 25h1.6l6-6.9 4.8 6.9H25l-7.2-10.5zm-2.1 2.5l-.7-1-5.6-7.8h2.4l4.5 6.3.7 1 5.8 8.1h-2.4l-4.7-6.6z"
            fill="#fff"
          />
        </svg>
      );

    case "google":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#fff" />
          <path d="M24.6 16.2c0-.7-.1-1.3-.2-1.9H16v3.7h4.8a4.1 4.1 0 0 1-1.8 2.7v2.3h2.9c1.7-1.6 2.7-3.9 2.7-6.8z" fill="#4285F4" />
          <path d="M16 25c2.4 0 4.5-.8 6-2.2l-2.9-2.3c-.8.5-1.8.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H7.9v2.4A9 9 0 0 0 16 25z" fill="#34A853" />
          <path d="M10.9 17.6a5.4 5.4 0 0 1 0-3.2V12H7.9a9 9 0 0 0 0 8l3-2.4z" fill="#FBBC05" />
          <path d="M16 10.6c1.3 0 2.5.5 3.4 1.3l2.6-2.6A9 9 0 0 0 7.9 12l3 2.4c.7-2.2 2.7-3.8 5.1-3.8z" fill="#EA4335" />
        </svg>
      );

    case "mekari-jurnal":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#5D3FD3" />
          <path d="M9 22V10h3.2l3.8 6.4L19.8 10H23v12h-2.8v-7.1l-3.4 5.5h-1.6l-3.4-5.5V22H9z" fill="#fff" />
        </svg>
      );

    case "accurate-online":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#D92D20" />
          <path d="M16 7l7.5 17h-3.2l-1.5-3.6h-5.6L11.7 24H8.5L16 7zm0 6.2l-1.8 4.4h3.6L16 13.2z" fill="#fff" />
        </svg>
      );

    case "xero":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <circle cx="16" cy="16" r="15" fill="#13B5EA" />
          <path d="M10.5 11.5l5.5 4.5-5.5 4.5m11-9L16 16l5.5 4.5" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
      );

    case "shopify":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#95BF47" />
          <path d="M22.5 10.5l-1.3-.2c-.2-.9-.9-1.8-2.1-1.8-.4 0-.7.1-1 .2-.3-.6-.9-1-1.6-1-1.4 0-2.3 1.2-2.6 2.6l-2.3.7-.9 12.6L19 25l4.8-1.1-1.3-13.4zm-6.1-1.2c.5 0 .8.3.9.7l-1.9.6c.2-.8.6-1.3 1-1.3zm2.6.6l-1.1.3c-.1-.5-.3-.9-.6-1.1.7-.1 1.4.2 1.7.8z" fill="#fff" />
        </svg>
      );

    case "shopee":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#EE4D2D" />
          <path d="M11 11.5a5 5 0 0 1 10 0h2l-.8 12.5H9.8L9 11.5h2zm2 0h6a3 3 0 0 0-6 0zm3 8.8c1.9 0 3.2-1 3.2-2.4 0-1.3-.9-1.9-2.8-2.3l-.9-.2c-.9-.2-1.3-.5-1.3-1 0-.6.6-1 1.5-1 .8 0 1.5.3 2 .8l1.2-1.2c-.8-.7-1.9-1.1-3.1-1.1-1.9 0-3.2 1-3.2 2.4 0 1.2.9 1.9 2.7 2.3l.9.2c1 .2 1.4.5 1.4 1 0 .6-.7 1-1.6 1-1 0-1.9-.4-2.5-1l-1.2 1.2c.9.9 2.2 1.3 3.7 1.3z" fill="#fff" />
        </svg>
      );

    case "tokopedia":
      return (
        <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#03AC0E" />
          <path d="M10.5 11.5c0-1.6 2.5-3 5.5-3s5.5 1.4 5.5 3v11H10.5v-11z" fill="#fff" />
          <circle cx="13.5" cy="15.5" r="1.6" fill="#03AC0E" />
          <circle cx="18.5" cy="15.5" r="1.6" fill="#03AC0E" />
          <path d="M14.2 19.2h3.6l-1.8 1.6-1.8-1.6z" fill="#F59E0B" />
        </svg>
      );

    default:
      return (
        <span className={`inline-flex shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-semibold ${className}`}>
          {slug.slice(0, 2).toUpperCase()}
        </span>
      );
  }
}
