type PasswordVisibilityToggleProps = {
  inputId: string;
  visible: boolean;
  onToggle: () => void;
  disabled?: boolean;
};

export function PasswordVisibilityToggle({
  inputId,
  visible,
  onToggle,
  disabled = false,
}: PasswordVisibilityToggleProps) {
  return (
    <button
      aria-controls={inputId}
      aria-label={visible ? "Hide password" : "Show password"}
      aria-pressed={visible}
      className="password-visibility-toggle"
      disabled={disabled}
      onClick={onToggle}
      type="button"
    >
      {visible ? (
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10.7 10.7 0 0 1 12 5c5.5 0 9 7 9 7a14.6 14.6 0 0 1-3.1 3.7M6.2 6.2C3.9 7.7 3 12 3 12s3.5 7 9 7a9.9 9.9 0 0 0 3-.5"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.8"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            d="M3 12s3.5-7 9-7 9 7 9 7-3.5 7-9 7-9-7-9-7Z"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.8"
          />
          <circle
            cx="12"
            cy="12"
            r="2.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          />
        </svg>
      )}
    </button>
  );
}
