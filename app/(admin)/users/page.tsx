import { InviteUserForm } from "@/components/users/invite-user-form";
import { UsersView } from "@/components/users/users-view";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "User Management" };

export default function UsersPage() {
  return (
    <div className="space-y-6">
      <InviteUserForm />
      <UsersView />
    </div>
  );
}
