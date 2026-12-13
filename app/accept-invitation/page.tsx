import { TokenFlow } from "@/components/auth/token-flow";

export default function AcceptInvitationPage() {
  return <TokenFlow title="Set up your account" description="Use the single-use token from your invitation email and choose a password of at least 14 characters." mode="accept" />;
}
