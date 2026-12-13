import { TokenFlow } from "@/components/auth/token-flow";

export default function ConfirmEmailPage() {
  return <TokenFlow title="Confirm your new email" description="Paste the token sent to the new address." mode="confirm-email" />;
}