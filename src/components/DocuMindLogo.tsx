export function DocuMindLogo({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="8" className="fill-[#0F172A] dark:fill-blue-600" />
      {/* Document outline */}
      <path
        d="M11 8.5C11 7.94772 11.4477 7.5 12 7.5H20.5L25 12V27.5C25 28.0523 24.5523 28.5 24 28.5H12C11.4477 28.5 11 28.0523 11 27.5V8.5Z"
        className="stroke-white/90"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M20 7.5V12.5H25" className="stroke-white/90" strokeWidth="1.6" strokeLinejoin="round" />
      {/* Agent neural node symbol inside document */}
      <circle cx="18" cy="19.5" r="2.2" className="fill-blue-400 dark:fill-white" />
      <circle cx="14.5" cy="24" r="1.4" className="fill-white/85" />
      <circle cx="21.5" cy="24" r="1.4" className="fill-white/85" />
      <path
        d="M16.9 21.4L15.3 22.9M19.1 21.4L20.7 22.9M18 17.3V15"
        className="stroke-blue-300 dark:stroke-white/85"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
