import styles from './Badge.module.css';

// Tipo oración y sin punto (rediseno 2026-12-02, como los mockups); antes iba en MAYÚSCULAS con un punto de color.
export function Badge({ variant = 'neutral', children }) {
  return (
    <span className={`${styles.badge} ${styles[variant]}`}>
      {children}
    </span>
  );
}
