import React from 'react';
import { motion } from 'framer-motion';

export interface PageTransitionProps {
  readonly children: React.ReactNode;
  readonly className?: string;
}

export const PageTransition: React.FC<Readonly<PageTransitionProps>> = ({ children, className = '' }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.992 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.994 }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};
