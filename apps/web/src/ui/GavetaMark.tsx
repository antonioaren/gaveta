/** Gaveta's own mark: a drawer front with its label holder and pull. */
export function GavetaMark({ width = 34 }: { readonly width?: number }) {
  return (
    <svg
      aria-hidden="true"
      className="gaveta-mark"
      width={width}
      height={Math.round(width * 0.8)}
      viewBox="0 0 40 32"
    >
      <rect className="gaveta-mark__front" width="40" height="32" rx="4" />
      <rect className="gaveta-mark__detail" x="10" y="6" width="20" height="9" rx="1.5" />
      <path
        className="gaveta-mark__detail"
        d="M13 21H27V22.5A3.5 3.5 0 0 1 23.5 26H16.5A3.5 3.5 0 0 1 13 22.5Z"
      />
    </svg>
  );
}
