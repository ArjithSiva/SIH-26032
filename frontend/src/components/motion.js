import { motion, MotionLinkBase } from './motionShim.jsx';

export const MotionDiv = motion.div;
export const MotionLink = MotionLinkBase;
export const MotionForm = motion.form;
export const MotionButton = motion.button;
export const MotionP = motion.p;
export const MotionLi = motion.li;

// Kept so call sites stay unchanged; the page-level CSS entrance does the work.
export const cardMotion = {};
export const cardMotionTap = {};
export const sectionMotion = {};
export const cardMotionDelayed = () => ({});
