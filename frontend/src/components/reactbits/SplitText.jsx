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
        <span
          key={`${word}-${idx}`}
          className="inline-block overflow-hidden pb-[0.08em] align-top"
          style={{ marginRight: idx < words.length - 1 ? '0.28em' : 0 }}
        >
          <motion.span
            aria-hidden="true"
            className="inline-block"
            initial={{ opacity: 0, y: '0.5em' }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.42,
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
