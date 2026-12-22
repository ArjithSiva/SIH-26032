import useInViewOnce from '../../hooks/useInViewOnce.js';

/** React Bits "AnimatedContent" behaviour with CSS transitions only. */
export default function AnimatedContent({
  children,
  distance = 24,
  direction = 'vertical',
  delay = 0,
  duration = 0.45,
  className = '',
}) {
  const [ref, shown, animate] = useInViewOnce();
  const offset = direction === 'horizontal' ? `translate3d(${distance}px,0,0)` : `translate3d(0,${distance}px,0)`;
  return (
    <div
      ref={ref}
      className={className}
      style={
        animate
          ? {
              opacity: shown ? 1 : 0,
              transform: shown ? 'none' : offset,
              transition: `opacity ${duration}s ease-out ${delay}s, transform ${duration}s cubic-bezier(0.22,1,0.36,1) ${delay}s`,
            }
          : undefined
      }
    >
      {children}
    </div>
  );
}
