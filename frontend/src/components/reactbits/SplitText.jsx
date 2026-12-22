/** Headline renders at once; the page entrance animates it with everything else. */
export default function SplitText({ text, className = '' }) {
  return <span className={className}>{text}</span>;
}
