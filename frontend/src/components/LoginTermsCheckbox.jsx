import { Link } from 'react-router-dom';

/**
 * Shared Terms & Privacy consent checkbox for OTP sign-in forms.
 */
export default function LoginTermsCheckbox({ checked, onChange }) {
  return (
    <label className="flex items-start gap-2.5 pt-1 text-[11px] leading-relaxed text-[#6B6560] cursor-pointer select-none">
      <input
        type="checkbox"
        required
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-3.5 w-3.5 rounded border-[#D4CEC2] accent-[#111111] shrink-0"
      />
      <span>
        I agree to Aapsarha&apos;s{' '}
        <Link
          to="/policy/terms"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-medium text-[#111111] hover:text-[#B8925A]"
        >
          Terms &amp; Conditions
        </Link>{' '}
        and{' '}
        <Link
          to="/policy/privacy"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-medium text-[#111111] hover:text-[#B8925A]"
        >
          Privacy Policy
        </Link>{' '}
        to receive my one-time sign-in code and order updates.
      </span>
    </label>
  );
}
