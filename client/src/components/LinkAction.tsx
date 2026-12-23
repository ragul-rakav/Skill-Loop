import { Link } from 'react-router-dom';
import clsx from 'clsx';

interface LinkActionProps {
  children: React.ReactNode;
  to?: string;
  href?: string;
  onClick?: () => void;
  inverse?: boolean;
  small?: boolean;
  className?: string;
  type?: 'button' | 'submit';
}

export function LinkAction({
  children,
  to,
  href,
  onClick,
  inverse = false,
  small = false,
  className,
  type = 'button',
}: LinkActionProps) {
  const classes = clsx(
    'editorial-link',
    inverse && 'editorial-link-inverse',
    small && 'editorial-link-sm',
    className
  );

  const inner = (
    <>
      <span>{children}</span>
      <span className="link-arrow" aria-hidden="true">→</span>
    </>
  );

  if (to) {
    return (
      <Link to={to} className={classes} onClick={onClick}>
        {inner}
      </Link>
    );
  }
  if (href) {
    return (
      <a href={href} className={classes} onClick={onClick}>
        {inner}
      </a>
    );
  }
  return (
    <button type={type} className={classes} onClick={onClick}>
      {inner}
    </button>
  );
}
