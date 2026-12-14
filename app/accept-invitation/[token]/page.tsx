import { TokenFlow } from "@/components/auth/token-flow";
import { invitationTokenFromUrl } from "@/lib/invitation-token";

export default async function AcceptInvitationPathPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const initialToken = invitationTokenFromUrl(`https://admin.academicsentinel.live/accept-invitation/${encodeURIComponent(token)}`);
  return <TokenFlow title="Set up your account" description="Use the single-use token from your invitation email and choose a password of at least 14 characters." mode="accept" initialToken={initialToken} />;
}
