import { useEffect, useState } from 'react';
import { BESTBUY_LOGO_IMAGE } from '../data/plans';

export function BrandMark({
  className = 'w-10 h-8',
  logoUrl,
  siteName = 'Bestbuy.com',
}: {
  className?: string;
  logoUrl?: string;
  siteName?: string;
}) {
  const [imgError, setImgError] = useState(false);
  const resolvedLogo = logoUrl && logoUrl.trim() ? logoUrl.trim() : BESTBUY_LOGO_IMAGE;

  useEffect(() => {
    setImgError(false);
  }, [resolvedLogo]);

  if (resolvedLogo && !imgError) {
    return (
      <span className={`${className} inline-flex items-center justify-center rounded-lg bg-white px-1.5 py-0.5 shadow-sm border border-[#FFF200]/70 overflow-hidden shrink-0`}>
        <img
          src={resolvedLogo}
          alt={`${siteName} logo`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain"
        />
      </span>
    );
  }

  return (
    <svg
      viewBox="0 0 44 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="nxGrad" x1="4" y1="32" x2="36" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0284C7" />
          <stop offset="55%" stopColor="#00D2FF" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      <path
        d="M5 32L12.5 9H19L23.5 22L31 11L35 14L25.5 32H19.5L15 18.5L10.5 32H5Z"
        fill="url(#nxGrad)"
      />
      <path d="M27 9L39 4L36.5 16.5L32.5 12.5L27 9Z" fill="#FACC15" />
    </svg>
  );
}
