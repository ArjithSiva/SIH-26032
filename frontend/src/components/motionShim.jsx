import { createElement, forwardRef } from 'react';
import { Link } from 'react-router-dom';

// Tiny stand-ins for the old animation library. Elements render immediately
// (no hidden-then-pop); mount effects are plain CSS classes.
const DROP = new Set([
  'initial', 'animate', 'exit', 'transition', 'whileHover', 'whileTap',
  'whileInView', 'viewport', 'variants', 'layout', 'layoutId', 'custom',
]);

function plain(Tag) {
  return forwardRef(function Plain(props, ref) {
    const rest = Object.fromEntries(Object.entries(props).filter(([key]) => !DROP.has(key)));
    return createElement(Tag, { ...rest, ref });
  });
}

export const motion = {
  div: plain('div'),
  span: plain('span'),
  form: plain('form'),
  button: plain('button'),
  p: plain('p'),
  li: plain('li'),
};
export const MotionLinkBase = plain(Link);
export const AnimatePresence = ({ children }) => children ?? null;
