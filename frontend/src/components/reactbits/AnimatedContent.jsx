import { motion, useReducedMotion } from 'framer-motion';

/**
 * React Bits-style AnimatedContent adapted for HarvQ using Framer Motion.
 * GPU-composited (transform + opacity only) and respects prefers-reduced-motion.
 */
export default function AnimatedContent({
  children,
  distance = 18,
  direction = 'vertical',
  delay = 0,
  duration = 0.45,
  className = '',
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  const offset = direction === 'horizontal' ? { x: distance, y: 0 } : { x: 0, y: distance };

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, ...offset }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
