const VARIANTS = {
  primary: "bg-gradient-to-r from-accent to-accent-2 text-accent-fg shadow-lg shadow-accent/20 hover:brightness-110",
  secondary: "border border-line bg-panel text-fg hover:border-subtle",
  danger: "bg-red-600 text-white hover:bg-red-500",
  ghost: "text-muted hover:text-fg",
};

export default function Button({ variant = "primary", className = "", loading = false, disabled, children, ...props }) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${VARIANTS[variant]} ${className}`}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
}
