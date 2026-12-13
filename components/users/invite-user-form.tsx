"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api";
import { FormEvent, useState } from "react";

export function InviteUserForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("STUDENT");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [resendUserId, setResendUserId] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setError("");
    try {
      const result = await apiRequest<{ emailDelivery: { status: string } }>("/users/invitations", {
        method: "POST",
        body: JSON.stringify({ name, email, role }),
      });
      setName("");
      setEmail("");
      setMessage(`Invitation queued. Delivery status: ${result.data.emailDelivery.status}. The setup link was not shown here.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to send the invitation.");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Invite an account</CardTitle>
        <CardDescription>Creates an unverified login and queues a single-use setup link. No password is chosen here.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={(event) => void submit(event)} className="grid gap-3 md:grid-cols-4">
          <Input label="Name" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} />
          <Input label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <label className="block text-sm font-medium text-slate-700">Role
            <select value={role} onChange={(event) => setRole(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3">
              <option value="ADMIN">Administrator</option>
              <option value="TEACHER">Teacher</option>
              <option value="STUDENT">Student</option>
            </select>
          </label>
          <div className="flex items-end"><Button type="submit">Send invitation</Button></div>
          {message ? <p className="text-sm text-slate-700 md:col-span-4">{message}</p> : null}
          {error ? <p role="alert" className="text-sm text-red-700 md:col-span-4">{error}</p> : null}
        </form>
        <form onSubmit={(event) => {
          event.preventDefault();
          setMessage("");
          setError("");
          void apiRequest<{ emailDelivery: { status: string } }>(`/users/${resendUserId}/invitations/resend`, { method: "POST" })
            .then((result) => setMessage(`Invitation resent. Delivery status: ${result.data.emailDelivery.status}.`))
            .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Unable to resend the invitation."));
        }} className="mt-4 grid gap-3 md:grid-cols-4">
          <Input label="Existing user id" value={resendUserId} onChange={(event) => setResendUserId(event.target.value)} required minLength={8} />
          <div className="flex items-end"><Button type="submit">Resend invitation</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}
