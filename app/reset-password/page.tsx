import { TokenFlow } from "@/components/auth/token-flow";

export default function ResetPasswordPage() {
  return (
    <div>
      <TokenFlow title="Forgot password" description="We will queue a reset message if the email belongs to an active account." mode="forgot" />
      <TokenFlow title="Choose a new password" description="Paste the token from the reset message. The link works once." mode="reset" />
    </div>
  );
}
