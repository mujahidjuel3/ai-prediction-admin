"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { PageHeader } from "@/components/ui/page-header";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useNotificationSocket } from "@/hooks/use-notification-socket";
import { Pagination } from "@/components/ui/pagination";
import { apiPatch, apiPost, apiQuery, apiRequest } from "@/lib/api";
import { useApiList } from "@/lib/use-api-list";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

interface Notification { id:string; title:string; message:string; readAt:string|null; createdAt:string; alertId:string|null; }
interface Recipient { id:string; name:string; email:string; role:string; status:string; }
interface EmailDelivery { id:string; status:string; attemptCount:number; providerMessageId:string|null; lastErrorCode:string|null; acceptedAt:string|null; }
interface SendResult { notification:Notification & {inAppVisible:boolean}; emailDelivery:EmailDelivery; duplicate?:boolean; }
interface DeliveryRow extends EmailDelivery { createdAt:string; updatedAt?:string; notification:{id:string;title:string;recipient:{name:string;email:string}}; }
interface EmailControls {
  emailPolicyApproved:boolean;
  smtpEnabled:boolean;
  workerEnabled:boolean;
  workerAutoRetry:boolean;
  automatedRiskAlertEmailEnabled:boolean;
  testEmailEnabled?:boolean;
  testRecipientCount?:number;
  testRecipientsMasked?:string[];
  emailProvider?:string;
  disclaimer:string;
}
interface DeliveryLog { id:string; action:string; changes:Record<string,unknown>|null; createdAt:string; }
interface RiskEmailAudit { id:string; action:string; actorId:string|null; createdAt:string; }
interface RiskEmailRow extends EmailDelivery {
  createdAt:string;
  audits:RiskEmailAudit[];
  notification:{
    id:string;
    title:string;
    recipient:{name:string;email:string};
    alert:{id:string;student:{name:string;studentNumber:string};term:{label:string}}|null;
  };
}

function deliveryStatusLabel(status: string): string {
  switch (status) {
    case "PENDING": return "Pending";
    case "SENDING": return "Sending";
    case "SMTP_ACCEPTED": return "Accepted";
    case "FAILED": return "Failed";
    case "SUPPRESSED_PREFERENCE": return "Not sent";
    case "SKIPPED_DISABLED": return "Not sent";
    default: return status;
  }
}

function deliveryMessage(result:SendResult) {
  const duplicate=result.duplicate?"Duplicate Idempotency-Key reused; no second send was attempted. ":"";
  const inApp=result.notification.inAppVisible?"In-app message saved.":"In-app delivery skipped by recipient preference.";
  const email=result.emailDelivery.status==="SMTP_ACCEPTED"
    ?"Accepted by the provider. This does not confirm inbox delivery."
    :result.emailDelivery.status==="SKIPPED_DISABLED"?"Not sent because email delivery is turned off."
    :result.emailDelivery.status==="SUPPRESSED_PREFERENCE"?"Not sent because the recipient has not opted in."
    :result.emailDelivery.status==="PENDING"?"Pending in the delivery queue."
    :result.emailDelivery.status==="SENDING"?"Sending."
    :`${deliveryStatusLabel(result.emailDelivery.status)}${result.emailDelivery.lastErrorCode?`: ${result.emailDelivery.lastErrorCode}`:""}.`;
  return `${duplicate}${inApp} ${email}`;
}

export function NotificationsView() {
  const [inboxFilter,setInboxFilter]=useState<"all"|"unread">("all");
  const [inboxQuery,setInboxQuery]=useState("");
  const [inboxSearch,setInboxSearch]=useState("");
  const [inboxPage,setInboxPage]=useState(1);
  const [deliveryStatus,setDeliveryStatus]=useState("");
  const [deliveryQuery,setDeliveryQuery]=useState("");
  const [deliverySearch,setDeliverySearch]=useState("");
  const [deliveryPage,setDeliveryPage]=useState(1);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setInboxSearch(inboxQuery.trim());
      setInboxPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [inboxQuery]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDeliverySearch(deliveryQuery.trim());
      setDeliveryPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [deliveryQuery]);
  const inboxPath = useMemo(() => `/notifications${apiQuery({ unread: inboxFilter === "unread" ? "true" : undefined, q: inboxSearch, page: inboxPage, pageSize: 25 })}`, [inboxFilter, inboxSearch, inboxPage]);
  const deliveryPath = useMemo(() => `/notifications/email-deliveries${apiQuery({ status: deliveryStatus, q: deliverySearch, page: deliveryPage, pageSize: 25 })}`, [deliveryStatus, deliverySearch, deliveryPage]);
  const {items,meta:inboxMeta,loading,error,reload}=useApiList<Notification>(inboxPath, true);
  const {items:users,loading:usersLoading,error:usersError,reload:reloadUsers}=useApiList<Recipient>("/users?page=1&pageSize=100");
  const {items:deliveries,meta:deliveryMeta,loading:deliveriesLoading,error:deliveriesError,reload:reloadDeliveries}=useApiList<DeliveryRow>(deliveryPath, true);
  const {items:riskEmails,loading:riskEmailsLoading,error:riskEmailsError,reload:reloadRiskEmails}=useApiList<RiskEmailRow>("/academic-risk/email-deliveries", true);
  const [recipientId,setRecipientId]=useState("");
  const [title,setTitle]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState("");
  const [actionError,setActionError]=useState("");
  const [controls,setControls]=useState<EmailControls|null>(null);
  const [controlsError,setControlsError]=useState("");
  const [logRows,setLogRows]=useState<DeliveryLog[]>([]);
  const [logFor,setLogFor]=useState<string|null>(null);
  const [testTo,setTestTo]=useState("");
  const [testSubject,setTestSubject]=useState("Academic Sentinel test email");
  const [testMessage,setTestMessage]=useState("Controlled test email to an allowlisted recipient only. Not a student risk alert.");
  const pendingKey=useRef<string|null>(null);
  const testKey=useRef<string|null>(null);
  const unread=items.filter((item)=>!item.readAt).length;

  useEffect(() => {
    let cancelled=false;
    void (async () => {
      try {
        const response=await apiRequest<EmailControls>("/notifications/email/controls");
        if(!cancelled){setControls(response.data);setControlsError("");}
      } catch(cause) {
        if(!cancelled)setControlsError(cause instanceof Error?cause.message:"Unable to load email controls.");
      }
    })();
    return () => { cancelled=true; };
  }, []);

  useNotificationSocket({
    enabled: true,
    onEvent: (event) => {
      if (inboxFilter === "unread" && event.readAt) return;
      void reload();
    },
    onReconnectSync: () => { void reload(); },
  });

  async function update(path:string,body?:unknown) {
    if(busy)return;
    setBusy(true);setActionError("");setFeedback("");
    try {
      if(body===undefined)await apiPost(path,{});else await apiPatch(path,body);
      const refreshed=await reload();
      setFeedback(refreshed.ok?"Notification state updated.":`Notification state updated, but the list could not refresh: ${refreshed.error}`);
    } catch(cause) { setActionError(cause instanceof Error?cause.message:"Unable to update notification."); }
    finally { setBusy(false); }
  }

  async function send(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();if(busy)return;
    pendingKey.current??=crypto.randomUUID();
    setBusy(true);setFeedback("");setActionError("");
    try {
      const response=await apiRequest<SendResult>("/notifications",{method:"POST",headers:{"Idempotency-Key":pendingKey.current},body:JSON.stringify({recipientId,title:title.trim(),message:message.trim()})});
      pendingKey.current=null;
      setTitle("");setMessage("");
      const [refreshed,deliveryRefresh]=await Promise.all([reload(),reloadDeliveries()]);
      const refreshErrors=[!refreshed.ok?`recipient list: ${refreshed.error}`:"",!deliveryRefresh.ok?`email history: ${deliveryRefresh.error}`:""].filter(Boolean);
      setFeedback(`${deliveryMessage(response.data)}${refreshErrors.length?` Refresh failed (${refreshErrors.join("; ")}).`:""}`);
    } catch(cause) { setActionError(cause instanceof Error?cause.message:"Unable to save notification."); }
    finally { setBusy(false); }
  }

  async function retryEmail(notificationId:string) {
    if(busy)return;
    setBusy(true);setFeedback("");setActionError("");
    try {
      const response=await apiPost<EmailDelivery>(`/notifications/${notificationId}/email/retry`,{});
      const refreshed=await reloadDeliveries();
      setFeedback(`${response.data.status==="SMTP_ACCEPTED"?"Accepted by the provider. This does not confirm inbox delivery.":`Email retry status: ${deliveryStatusLabel(response.data.status)}${response.data.lastErrorCode?` (${response.data.lastErrorCode})`:""}.`}${refreshed.ok?"":` Email history refresh failed: ${refreshed.error}`}`);
    } catch(cause) { setActionError(cause instanceof Error?cause.message:"Unable to retry email."); }
    finally { setBusy(false); }
  }

  async function loadLogs(notificationId:string) {
    if(busy)return;
    setBusy(true);setActionError("");
    try {
      const response=await apiRequest<DeliveryLog[]>(`/notifications/${notificationId}/email/logs?page=1&pageSize=50`);
      setLogFor(notificationId);
      setLogRows(response.data);
    } catch(cause) { setActionError(cause instanceof Error?cause.message:"Unable to load delivery logs."); }
    finally { setBusy(false); }
  }

  async function sendTestEmail(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();if(busy)return;
    testKey.current??=crypto.randomUUID();
    setBusy(true);setFeedback("");setActionError("");
    try {
      const response=await apiRequest<SendResult & {disclaimer?:string}>("/notifications/email/test",{
        method:"POST",
        headers:{"Idempotency-Key":testKey.current},
        body:JSON.stringify({to:testTo.trim(),subject:testSubject.trim(),message:testMessage.trim()}),
      });
      testKey.current=null;
      const refreshed=await reloadDeliveries();
      setFeedback(`${deliveryMessage(response.data)} ${response.data.disclaimer??""}${refreshed.ok?"":` Email history refresh failed: ${refreshed.error}`}`);
    } catch(cause) { setActionError(cause instanceof Error?cause.message:"Unable to send test email."); }
    finally { setBusy(false); }
  }

  return <div className="space-y-4">
    <PageHeader title="Notifications" description="Your inbox is separate from email you send. Email is attempted only when the recipient opted in and delivery is enabled. Accepted means the provider accepted the message. It does not confirm inbox delivery. Automated risk-alert email remains disabled. Test emails only reach the allowlist." actions={<Button variant="outline" disabled={!unread||busy} onClick={()=>void update("/notifications/read-all")}>Mark all read</Button>}/>
    <Card className="p-4 space-y-2">
      <h2 className="text-lg font-semibold leading-6 text-slate-900">Email controls</h2>
      {controlsError?<p role="alert" className="text-sm text-danger">{controlsError}</p>:null}
      {controls?<ul className="space-y-1 text-sm leading-5 text-slate-700">
        <li>Policy approved: {controls.emailPolicyApproved?"yes":"no"}</li>
        <li>Transport enabled: {controls.smtpEnabled?"yes":"no"}{controls.emailProvider?` (${controls.emailProvider})`:""}</li>
        <li>Background worker: {controls.workerEnabled?"yes":"no"}{controls.workerAutoRetry?" (auto-retry on)":" (auto-retry off)"}</li>
        <li>Automated risk-alert email: {controls.automatedRiskAlertEmailEnabled?"yes":"disabled until university approval"}</li>
        <li>Test email: {controls.testEmailEnabled?"enabled":"disabled"} · allowlisted recipients: {controls.testRecipientCount??0}</li>
        {controls.testRecipientsMasked?.length?<li>Allowlist (masked): {controls.testRecipientsMasked.join(", ")}</li>:null}
        <li className="text-[13px] leading-5 text-slate-600">{controls.disclaimer}</li>
      </ul>:<p className="text-sm text-slate-600">Loading controls…</p>}
    </Card>
    <Card className="p-4 space-y-3">
      <h2 className="text-lg font-semibold leading-6 text-slate-900">Controlled test email</h2>
      <p className="text-[13px] leading-5 text-slate-600">Sends only to emails listed in the server allowlist. This is a controlled test. It is not a student risk alert.</p>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event)=>void sendTestEmail(event)}>
        <Input label="Allowlisted recipient email" type="email" value={testTo} required onChange={(event)=>setTestTo(event.target.value)}/>
        <Input label="Subject" value={testSubject} maxLength={180} required onChange={(event)=>setTestSubject(event.target.value)}/>
        <label className="text-sm font-medium text-slate-700 sm:col-span-2">Message<textarea className="mt-1 min-h-24 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" value={testMessage} maxLength={1000} required onChange={(event)=>setTestMessage(event.target.value)}/></label>
        <div className="sm:col-span-2"><Button type="submit" disabled={busy||!controls?.testEmailEnabled||!testTo.trim()}>{busy?"Sending…":"Send test email"}</Button></div>
      </form>
    </Card>
    <Card className="p-4"><h2 className="mb-3 text-lg font-semibold leading-6 text-slate-900">Send a manual message</h2><form className="grid gap-3 sm:grid-cols-2" onSubmit={(event)=>void send(event)}>
      {usersLoading?<p className="text-sm">Loading recipients…</p>:usersError?<div role="alert" className="sm:col-span-2"><ErrorState description={usersError} onRetry={()=>void reloadUsers()}/></div>:<Select label="Recipient" value={recipientId} onChange={(event)=>setRecipientId(event.target.value)} required options={[{label:"Select a recipient",value:""},...users.filter((user)=>user.status==="ACTIVE").map((user)=>({label:`${user.name} · ${user.role} · ${user.email}`,value:user.id}))]}/>}
      <Input label="Title" value={title} maxLength={180} required onChange={(event)=>setTitle(event.target.value)}/>
      <label className="text-sm font-medium text-slate-700 sm:col-span-2">Message<textarea className="mt-1 min-h-24 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" value={message} maxLength={1000} required onChange={(event)=>setMessage(event.target.value)}/></label>
      <div className="sm:col-span-2"><Button type="submit" disabled={busy||usersLoading||Boolean(usersError)||!recipientId||!title.trim()||!message.trim()}>{busy?"Processing…":"Save manual message"}</Button></div>
    </form>
    {feedback?<p role="status" className="mt-3 text-sm">{feedback}</p>:null}{actionError?<p role="alert" className="mt-3 text-sm text-danger">{actionError}</p>:null}
    </Card>
    <section className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold leading-6 text-slate-900">Your inbox</h2>
          <p className="text-[13px] leading-5 text-slate-600">Messages received by this admin account. This is not the list of messages sent to other people.</p>
        </div>
        <Select label="Inbox filter" value={inboxFilter} onChange={(event)=>{ setInboxFilter(event.target.value as "all"|"unread"); setInboxPage(1); }} options={[{label:"All",value:"all"},{label:"Unread only",value:"unread"}]}/>
      </div>
      <Input label="Search inbox" placeholder="Title or message" value={inboxQuery} onChange={(event)=>setInboxQuery(event.target.value)} />
      {loading?<LoadingState label="Loading notifications"/>:error?<ErrorState description={error} onRetry={()=>void reload()}/>:items.length===0?<Card><EmptyState title="No notifications" description="No notifications in this account's inbox match the current filter."/></Card>:<Card><div className="space-y-3 p-4">{items.map((item)=><div key={item.id} className="flex flex-col gap-3 border-b border-slate-100 pb-3 last:border-0 sm:flex-row sm:items-start sm:justify-between"><div><p className="font-medium text-slate-900">{item.title}{!item.readAt?<span className="ml-2 rounded bg-blue-50 px-2 py-0.5 text-xs text-blue-700">Unread</span>:null}</p><p className="mt-1 text-sm leading-5 text-slate-700">{item.message}</p><p className="mt-2 text-xs leading-4 text-slate-600">{new Date(item.createdAt).toLocaleString()}{item.alertId?` · Alert ${item.alertId}`:""}</p></div>{!item.readAt?<Button size="sm" variant="outline" disabled={busy} onClick={()=>void update(`/notifications/${item.id}/read`,{})}>Mark read</Button>:null}</div>)}{inboxMeta?<Pagination page={inboxMeta.page} pageCount={Math.max(1, inboxMeta.totalPages)} pageSize={inboxMeta.pageSize} total={inboxMeta.total} onPageChange={setInboxPage} />:null}</div></Card>}
    </section>
    <section className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold leading-6 text-slate-900">Sent email history</h2>
          <p className="text-[13px] leading-5 text-slate-600">Email sent to recipients. This is separate from your inbox. Pending, Sending, Accepted, and Failed describe provider processing. Accepted does not confirm inbox delivery.</p>
        </div>
        <Select label="Status filter" value={deliveryStatus} onChange={(event)=>{ setDeliveryStatus(event.target.value); setDeliveryPage(1); }} options={[
          {label:"All statuses",value:""},
          {label:"Pending",value:"PENDING"},
          {label:"Sending",value:"SENDING"},
          {label:"Accepted",value:"SMTP_ACCEPTED"},
          {label:"Failed",value:"FAILED"},
          {label:"Not sent, preference",value:"SUPPRESSED_PREFERENCE"},
          {label:"Not sent, disabled",value:"SKIPPED_DISABLED"},
        ]}/>
      </div>
      <Input label="Search sent email" placeholder="Title, recipient name, or email" value={deliveryQuery} onChange={(event)=>setDeliveryQuery(event.target.value)} />
      {deliveriesLoading?<LoadingState label="Loading email delivery status"/>:deliveriesError?<ErrorState description={deliveriesError} onRetry={()=>void reloadDeliveries()}/>:deliveries.length===0?<Card><EmptyState title="No email attempts" description="Manual message email attempts will appear here, including preference and configuration skips."/></Card>:<Card><div className="space-y-2 p-4">{deliveries.map((row)=><div key={row.id} className="flex flex-col gap-3 border-b border-slate-100 pb-3 last:border-0 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-medium">{row.notification.title} · {row.notification.recipient.name}</p><p className="text-sm leading-5 text-slate-700">{deliveryStatusLabel(row.status)} · {row.attemptCount} attempt(s){row.lastErrorCode?` · ${row.lastErrorCode}`:""} · {new Date(row.createdAt).toLocaleString()}</p>{row.status==="SMTP_ACCEPTED"?<p className="text-xs leading-4 text-slate-600">Accepted by the provider. This does not confirm inbox delivery.{row.providerMessageId?` Reference ${row.providerMessageId}.`:""}</p>:null}</div><div className="flex gap-2">{row.status==="FAILED"?<Button size="sm" variant="outline" disabled={busy} onClick={()=>void retryEmail(row.notification.id)}>Retry email</Button>:null}<Button size="sm" variant="outline" disabled={busy} onClick={()=>void loadLogs(row.notification.id)}>Logs</Button></div></div>)}{deliveryMeta?<Pagination page={deliveryMeta.page} pageCount={Math.max(1, deliveryMeta.totalPages)} pageSize={deliveryMeta.pageSize} total={deliveryMeta.total} onPageChange={setDeliveryPage} />:null}</div></Card>}
      {logFor?<Card className="p-4 space-y-2"><div className="flex items-center justify-between"><h3 className="font-medium">Delivery logs · {logFor}</h3><Button size="sm" variant="outline" onClick={()=>{setLogFor(null);setLogRows([]);}}>Close</Button></div>{logRows.length===0?<p className="text-sm text-slate-600">No structured delivery logs for this notification.</p>:<ul className="space-y-1 text-sm">{logRows.map((log)=><li key={log.id}><span className="font-medium">{log.action}</span> · {new Date(log.createdAt).toLocaleString()}</li>)}</ul>}</Card>:null}
    </section>
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold leading-6 text-slate-900">Risk alert emails</h2>
        <p className="text-[13px] leading-5 text-slate-600">Manually confirmed student risk notices. These are separate from your inbox and from manual messages. Accepted means the provider accepted the message. It does not confirm inbox delivery.</p>
      </div>
      {riskEmailsLoading?<LoadingState label="Loading risk alert emails"/>:riskEmailsError?<ErrorState description={riskEmailsError} onRetry={()=>void reloadRiskEmails()}/>:riskEmails.length===0?<Card><EmptyState title="No risk alert emails" description="Confirmed student risk alert emails will appear here."/></Card>:<Card><div className="space-y-3 p-4">{riskEmails.map((row)=><div key={row.id} className="border-b border-slate-100 pb-3 last:border-0"><p className="font-medium">{row.notification.alert?.student.name ?? row.notification.recipient.name} · {row.notification.alert?.term.label ?? "Term unavailable"}</p><p className="text-sm leading-5 text-slate-700">{row.notification.title}</p><p className="text-sm leading-5 text-slate-700">{deliveryStatusLabel(row.status)} · {row.attemptCount} attempt(s){row.lastErrorCode?` · ${row.lastErrorCode}`:""} · {row.notification.recipient.email}</p><p className="text-xs leading-4 text-slate-600">Created {new Date(row.createdAt).toLocaleString()}{row.acceptedAt?` · Accepted ${new Date(row.acceptedAt).toLocaleString()}`:""}{row.providerMessageId?` · Reference ${row.providerMessageId}`:""}</p>{row.audits.length?<ul className="mt-1 text-xs leading-4 text-slate-600">{row.audits.map((audit)=><li key={audit.id}>{audit.action} · {new Date(audit.createdAt).toLocaleString()}{audit.actorId?` · admin ${audit.actorId}`:""}</li>)}</ul>:null}</div>)}</div></Card>}
    </section>
  </div>;
}
