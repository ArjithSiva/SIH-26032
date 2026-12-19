import { motion, useReducedMotion } from 'framer-motion';

/**
 * React Bits-style SplitText (word-by-word reveal) for hero headlines.
 * Avoids layout shift and honours prefers-reduced-motion.
 */
export default function SplitText({
  text,
  className = '',
  delay = 0,
  stagger = 0.045,
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced || !text) {
    return <span className={className}>{text}</span>;
  }

  const words = text.split(' ');
  return (
    <span className={className} aria-label={text}>
      {words.map((word, idx) => (
        <span key={`${word}-${idx}`} className="inline-block overflow-hidden align-top mr-[0.26em] last:mr-0">
          <motion.span
            aria-hidden="true"
            className="inline-block"
            initial={{ opacity: 0, y: '0.65em' }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.45,
              delay: delay + idx * stagger,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </span>
  );
}
