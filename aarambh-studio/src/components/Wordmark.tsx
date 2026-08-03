export function Wordmark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect x="1.5" y="1.5" width="37" height="37" rx="9" fill="#003057" stroke="#1E3B4D" />
      <path d="M11 28V13l9 6.5L29 13v15" stroke="#C9A227" strokeWidth="2.3" strokeLinejoin="round" fill="none" />
      <circle cx="20" cy="25" r="2.2" fill="#C9A227" />
    </svg>
  );
}
