/** Scan-sector outline with an ECG trace (D91). Takes its colour from the text colour. */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <svg data-slot="brand-logo" aria-hidden viewBox="0 0 32 32" width={30} height={30} className={className}
      fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 4 4.5 24.5a23 23 0 0 0 23 0z" />
      <path d="M8.5 19h4l2-4.5 3 8 2-3.5h4" />
    </svg>
  );
}
