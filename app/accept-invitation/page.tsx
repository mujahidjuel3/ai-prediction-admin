import { TokenFlow } from "@/components/auth/token-flow";
import { invitationTokenFromUrl } from "@/lib/invitation-token";

export default async function AcceptInvitationPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const params = await searchParams;
  const raw = Array.isArray(params.token) ? params.token[0] : params.token;
  const initialToken = invitationTokenFromUrl(raw
    ? `https://admin.academicsentinel.live/accept-invitation?token=${encodeURIComponent(raw)}`
    : "https://admin.academicsentinel.live/accept-invitation");
  return <TokenFlow title="Set up your account" description="Use the single-use token from your invitation email and choose a password of at least 14 characters." mode="accept" initialToken={initialToken} />;
}
