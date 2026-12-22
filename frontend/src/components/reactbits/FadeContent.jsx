import AnimatedContent from './AnimatedContent.jsx';

export default function FadeContent({ children, delay = 0, duration = 0.4, className = '' }) {
  return (
    <AnimatedContent distance={0} delay={delay} duration={duration} className={className}>
      {children}
    </AnimatedContent>
  );
}
