import { TokenFlow } from "@/components/auth/token-flow";

export default function VerifyEmailPage() {
  return <TokenFlow title="Confirm your email" description="Paste the token from the confirmation message." mode="verify" />;
}
