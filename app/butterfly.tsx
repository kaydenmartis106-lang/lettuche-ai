export default function Butterfly({ size = 24 }: { size?: number }) {
  return (
    <svg className="butterfly" width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <g className="butterfly-wings">
        <path fill="#fff" d="M23 27C15 28 4 24 3 12 2 6 4 5 10 7c8 3 12 10 13 20ZM25 27c8 1 19-3 20-15 1-6-1-7-7-5-8 3-12 10-13 20Z" />
        <path fill="#dfc0ff" d="M22 28c-2 9-8 14-13 12-5-2-4-11 2-13 3 1 7 2 11 1Zm4 0c2 9 8 14 13 12 5-2 4-11-2-13-3 1-7 2-11 1Z" />
        <path d="M7 12c5 1 10 6 12 11m22-11c-5 1-10 6-12 11M11 35c2-1 4-3 5-5m21 5c-2-1-4-3-5-5" stroke="#a066ee" strokeWidth="1.55" strokeLinecap="round" />
      </g>
      <path d="M24 35V23m0 0c0-5-3-7-5-8m5 8c0-5 3-7 5-8" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}
