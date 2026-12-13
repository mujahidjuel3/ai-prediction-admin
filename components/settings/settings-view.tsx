"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { LoadingState } from "@/components/ui/loading-state";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet, apiPatch, apiRequest } from "@/lib/api";
import { useEffect, useState } from "react";

interface Profile {
  id: string;
  name: string;
  email: string;
  role: string;
  preference: { inApp: boolean; email: boolean; weeklySummary: boolean; categories: Record<string, unknown> } | null;
}

export function SettingsView() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setProfile((await apiGet<Profile>("/users/me")).data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load profile.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    setMessage("");
    try {
      const result = await apiPatch<Profile>("/users/me", { name: profile.name });
      setProfile((current) => current ? { ...current, ...result.data } : current);
      setMessage("Profile saved to the database.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Unable to save profile.");
    }
  }

  async function savePreference(key: "inApp" | "email" | "weeklySummary", value: boolean) {
    if (!profile) return;
    try {
      const result = await apiPatch("/users/me/preferences", { [key]: value });
      setProfile({ ...profile, preference: result.data as Profile["preference"] });
      setMessage("Preferences saved to the database.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Unable to save preferences.");
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Profile and preferences" description="Profile and notification preferences are stored for your authenticated account. Academic thresholds and institution settings are not configured by this API." />
      {loading ? <LoadingState label="Loading account settings" /> : error ? <ErrorState description={error} onRetry={() => void load()} /> : profile ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Administrator profile</CardTitle>
              <CardDescription>{profile.role} · {profile.email}</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(event) => void saveProfile(event)} className="max-w-xl space-y-3">
                <Input label="Name" value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} required />
                <Input label="Email" type="email" value={profile.email} readOnly />
                <Button type="submit">Save profile</Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Notification preferences</CardTitle>
              <CardDescription>Toggle preferences saved against this user account.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(["inApp", "email", "weeklySummary"] as const).map((key) => (
                <label key={key} className="flex items-center gap-3 text-sm leading-5 text-slate-700">
                  <input type="checkbox" checked={profile.preference?.[key] ?? (key === "inApp")} onChange={(event) => void savePreference(key, event.target.checked)} />
                  {key === "inApp" ? "In-app notifications" : key === "email" ? "Email notifications" : "Weekly summary"}
                </label>
              ))}
            </CardContent>
          </Card>
          <SecurityCard onMessage={setMessage} />
        </>
      ) : null}
      {message ? <p role="status" className="text-sm leading-5 text-slate-600">{message}</p> : null}
    </div>
  );
}

function SecurityCard({ onMessage }: { onMessage: (value: string) => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [nextEmail, setNextEmail] = useState("");
  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    try {
      await apiRequest("/auth/change-password", { method: "POST", body: JSON.stringify({ currentPassword, newPassword }) });
      setCurrentPassword("");
      setNewPassword("");
      onMessage("Password updated and other sessions were signed out.");
    } catch (cause) {
      onMessage(cause instanceof Error ? cause.message : "Unable to change password.");
    }
  }
  async function changeEmail(event: React.FormEvent) {
    event.preventDefault();
    try {
      await apiRequest("/auth/email-change", { method: "POST", body: JSON.stringify({ email: nextEmail, currentPassword }) });
      setNextEmail("");
      onMessage("A confirmation was queued for the new email. The current address stays active until it is confirmed.");
    } catch (cause) {
      onMessage(cause instanceof Error ? cause.message : "Unable to start the email change.");
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Password and email</CardTitle>
        <CardDescription>Password changes revoke every session. Email changes wait for a confirmation link.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={(event) => void changePassword(event)} className="space-y-3">
          <Input label="Current password" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
          <Input label="New password" type="password" minLength={14} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
          <Button type="submit">Change password</Button>
        </form>
        <form onSubmit={(event) => void changeEmail(event)} className="space-y-3">
          <Input label="New email" type="email" value={nextEmail} onChange={(event) => setNextEmail(event.target.value)} required />
          <Button type="submit">Send confirmation</Button>
        </form>
      </CardContent>
    </Card>
  );
}
