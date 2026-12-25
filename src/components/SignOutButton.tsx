export default function SignOutButton({
  className,
  children,
}: {
  className: string;
  children: string;
}) {
  return (
    <form action="/auth/sign-out" method="post">
      <button type="submit" className={className}>{children}</button>
    </form>
  );
}
