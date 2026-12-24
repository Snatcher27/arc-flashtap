import { TERMS_MAX_BYTES } from "@/lib/escrow";

// Byte counter for the public escrow terms.
export function TermsCount({ bytes }) {
  return (
    <p className={`mt-1 text-right text-xs ${bytes > TERMS_MAX_BYTES ? "text-danger" : "text-subtle"}`}>
      {bytes}/{TERMS_MAX_BYTES} bytes
    </p>
  );
}
