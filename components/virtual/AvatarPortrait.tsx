import type { AvatarLook } from "./look";

/** A 2D portrait of the same avatar used in WebGL, so the studio keeps working without a GPU. */
export function AvatarPortrait({ look, size = 180, label }: { look: AvatarLook; size?: number; label?: string }) {
  const hair = look.hair || "#2b1d16";
  const outfit = look.outfit || "#5c554a";
  const hatKind = look.hatKind ?? "";
  const accessoryKind = look.accessoryKind ?? "";
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label={label ?? "Avatar"} className="block rounded-2xl">
      <defs>
        <linearGradient id="va-sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f1eadc" />
          <stop offset="1" stopColor="#dfd2bb" />
        </linearGradient>
      </defs>
      <rect width="200" height="200" fill="url(#va-sky)" />
      {/* arch niche */}
      <path d="M42 200V92a58 58 0 0 1 116 0v108z" fill="#f7f3ea" opacity="0.75" />
      <path d="M52 200V94a48 48 0 0 1 96 0v106z" fill="#e7d8c1" opacity="0.5" />
      {/* body */}
      <path d="M52 200c2-38 20-54 48-54s46 16 48 54z" fill={outfit} />
      <rect x="88" y="128" width="24" height="22" rx="8" fill="#e8b98f" />
      {/* scarf */}
      {look.accessory && accessoryKind.includes("scarf") && (
        <g>
          <path d="M68 150c18 12 46 12 64 0l-4 16c-18 9-38 9-56 0z" fill={look.accessory} />
          <rect x="112" y="162" width="13" height="38" rx="5" fill={look.accessory} transform="rotate(-8 112 162)" />
        </g>
      )}
      {/* satchel strap */}
      {look.accessory && accessoryKind.includes("satchel") && (
        <g>
          <path d="M72 148l70 50" stroke={look.accessory} strokeWidth="7" strokeLinecap="round" />
          <rect x="128" y="166" width="34" height="30" rx="5" fill={look.accessory} />
          <rect x="132" y="166" width="26" height="10" rx="3" fill="#00000022" />
        </g>
      )}
      {/* head */}
      <circle cx="100" cy="92" r="36" fill="#e8b98f" />
      <circle cx="64" cy="94" r="7" fill="#e8b98f" />
      <circle cx="136" cy="94" r="7" fill="#e8b98f" />
      {/* hair */}
      <path d="M64 86c0-24 16-38 36-38s36 14 36 38c-7-12-18-18-36-18s-29 6-36 18z" fill={hair} />
      {/* face */}
      <circle cx="87" cy="94" r="3.6" fill="#1d1a17" />
      <circle cx="113" cy="94" r="3.6" fill="#1d1a17" />
      <path d="M90 106c6 5 14 5 20 0" stroke="#8a4b3a" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      {/* hat */}
      {look.hat && hatKind.includes("turban") && (
        <g fill={look.hat}>
          <ellipse cx="100" cy="58" rx="34" ry="15" />
          <ellipse cx="100" cy="48" rx="20" ry="13" />
        </g>
      )}
      {look.hat && hatKind.includes("cap") && (
        <g fill={look.hat}>
          <path d="M66 62c2-22 16-32 34-32s32 10 34 32z" />
          <path d="M100 58h44c0 8-20 12-44 8z" />
        </g>
      )}
      {look.hat && hatKind.includes("traditional") && (
        <g fill={look.hat}>
          <ellipse cx="100" cy="62" rx="42" ry="9" />
          <path d="M78 60L100 26l22 34z" />
          <rect x="80" y="52" width="40" height="7" rx="3" fill="#e9b872" />
        </g>
      )}
      {look.hat && !hatKind.includes("turban") && !hatKind.includes("cap") && !hatKind.includes("traditional") && (
        <rect x="72" y="44" width="56" height="20" rx="8" fill={look.hat} />
      )}
      {look.frame && (
        <rect x="5" y="5" width="190" height="190" rx="18" fill="none" stroke={look.frame} strokeWidth="6" />
      )}
    </svg>
  );
}
