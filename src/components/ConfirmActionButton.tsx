'use client';

export default function ConfirmActionButton({
  children,
  message,
  className,
}: {
  children: React.ReactNode;
  message: string;
  className: string;
}) {
  return (
    <button
      type="submit"
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
      className={className}
    >
      {children}
    </button>
  );
}
