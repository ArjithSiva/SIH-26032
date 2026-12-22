import { useLayoutEffect, useRef, useState } from 'react';

/**
 * `shown` is true straight away for anything already on screen, so nothing
 * flickers in after load. Only content below the fold waits for the scroll.
 */
export default function useInViewOnce() {
  const ref = useRef(null);
  const [state, setState] = useState({ shown: true, animate: false });

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || !window.IntersectionObserver) return undefined;
    if (node.getBoundingClientRect().top < window.innerHeight) return undefined;
    setState({ shown: false, animate: true });
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setState({ shown: true, animate: true });
        observer.disconnect();
      },
      { rootMargin: '0px 0px -40px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return [ref, state.shown, state.animate];
}
