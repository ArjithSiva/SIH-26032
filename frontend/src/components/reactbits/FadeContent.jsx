import { motion, useReducedMotion } from 'framer-motion';

/**
 * React Bits-style FadeContent adapted for HarvQ using Framer Motion.
 * Clean opacity fade without heavy blur filters.
 */
export default function FadeContent({
  children,
  delay = 0,
  duration = 0.4,
  className = '',
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration, delay, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}
