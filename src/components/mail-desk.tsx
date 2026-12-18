"use client";
import { useState } from "react";
import {
  apiEnabled,
  collaboration,
  incomingMail,
  mailLog,
  mailStatus,
  sendEmail,
  type IncomingMail,
  type MailLogRow,
} from "@/lib/api";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";

export function MailDesk() {
  const s = useStore(),
    can = useCan();
  const [messages, setMessages] = useState<IncomingMail[]>([]),
    [log, setLog] = useState<MailLogRow[]>([]);
  const [query, search] = useState(""),
    [to, address] = useState(""),
    [subject, title] = useState(""),
    [body, write] = useState(""),
    [id, select] = useState(0);
  const [info, status] = useState(""),
    [busy, wait] = useState(false),
    [result, notify] = useState(""),
    [provider, setProvider] = useState("none");
  if (!can("office.records")) return null;
  const jobs = s.workOrders.filter((w) => !w.voided);
  const w = jobs.find((x) => x.id === id);
  async function run(action: () => Promise<void>) {
    wait(true);
    notify("");
    try {
      await action();
    } catch (e) {
      notify((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function refresh() {
    setMessages([]);
    void run(async () => {
      const [out, history] = await Promise.all([mailStatus(), mailLog()]);
      setLog(history);
      setProvider(out.provider);
      status("Checking inbox…");
      const inbox = await incomingMail().catch((e) => {
        status("Incoming mail unavailable");
        throw e;
      });
      setMessages(inbox.messages);
      status(
        inbox.connected
          ? "Latest " + inbox.messages.length + " messages"
          : "Incoming mail is not configured",
      );
    });
  }
  return (
    <details
      className="card p-4 space-y-3"
      onToggle={(e) => {
        if (e.currentTarget.open && apiEnabled && !info) refresh();
      }}
    >
      <summary className="font-semibold cursor-pointer">
        Email · shared mailbox
      </summary>
      <div className="flex gap-2 items-center flex-wrap">
        <span className="label">
          {apiEnabled
            ? info + " · Outgoing " + provider
            : "Local demo · compose in your email app"}
        </span>
        {apiEnabled && (
          <button disabled={busy} className="btn btn-sm" onClick={refresh}>
            Refresh mail
          </button>
        )}
      </div>
      <label className="label">
        Link email to work
        <select
          className="field block"
          value={id}
          onChange={(e) => select(+e.target.value)}
        >
          <option value={0}>Choose a work order or quote</option>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.kind} #{j.id} · {j.customerRequest.slice(0, 55)}
            </option>
          ))}
        </select>
      </label>
      {messages.length > 0 && (
        <input
          className="field"
          value={query}
          placeholder="Search sender, subject or message"
          onChange={(e) => search(e.target.value)}
        />
      )}
      <div className="max-h-80 overflow-auto divide-y divide-line">
        {messages
          .filter((m) =>
            [m.from, m.subject, m.body]
              .join(" ")
              .toLowerCase()
              .includes(query.toLowerCase()),
          )
          .map((m) => (
            <details className="py-2" key={m.uid}>
              <summary className="cursor-pointer break-words">
                {m.subject} · {m.from}
              </summary>
              <p className="label">{m.date}</p>
              <p className="whitespace-pre-wrap break-words py-3">{m.body}</p>
              <div className="flex gap-2 flex-wrap">
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    address(m.from);
                    title("Re: " + m.subject);
                  }}
                >
                  Prepare reply
                </button>
                <button
                  className="btn btn-sm"
                  disabled={!w || busy}
                  onClick={() => {
                    if (
                      !w ||
                      !confirm(
                        "Share this message as an office discussion on #" +
                          id +
                          "?",
                      )
                    )
                      return;
                    void run(async () => {
                      const root = crypto.randomUUID();
                      await collaboration.add({
                        root,
                        id: root,
                        scope: w.kind + " " + id,
                        category: "post",
                        title: m.subject.slice(0, 240),
                        body: (
                          "Email from " +
                          m.from +
                          " · " +
                          m.date +
                          "\n" +
                          m.body
                        ).slice(0, 5000),
                        author: "",
                        created: new Date().toISOString(),
                      });
                      window.dispatchEvent(new Event("office-refresh"));
                      notify("Shared in discussions on #" + id);
                    });
                  }}
                >
                  Share with office
                </button>
              </div>
            </details>
          ))}
      </div>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!apiEnabled || provider === "none") {
            location.href =
              "mailto:" +
              encodeURIComponent(to) +
              "?subject=" +
              encodeURIComponent(subject) +
              "&body=" +
              encodeURIComponent(body);
            return;
          }
          if (!w || !confirm("Send to " + to + " and log on #" + id + "?"))
            return;
          void run(async () => {
            const reply = await sendEmail({
              kind: "note",
              woId: id,
              to: [to],
              subject,
              body,
            });
            if (reply.status === "sent") {
              write("");
              notify("Email sent");
              setLog(await mailLog());
            } else notify(reply.error || "Email was not sent");
          });
        }}
      >
        <input
          className="field"
          type="email"
          required
          value={to}
          placeholder="Recipient email"
          onChange={(e) => address(e.target.value)}
        />
        <input
          className="field"
          required
          value={subject}
          placeholder="Email subject"
          onChange={(e) => title(e.target.value)}
        />
        <textarea
          className="field min-h-24"
          required
          maxLength={10000}
          value={body}
          placeholder="Write email"
          onChange={(e) => write(e.target.value)}
        />
        <button
          className="btn btn-primary"
          disabled={busy || (provider !== "none" && !w)}
        >
          {provider === "none" ? "Open email app" : "Review and send"}
        </button>
      </form>
      {result && <p role="status">{result}</p>}
      {!!log.length && (
        <details>
          <summary>Outgoing history · {log.length}</summary>
          <div className="max-h-60 overflow-auto">
            {log.map((m) => (
              <p key={m.id} className="py-2 border-b border-line break-words">
                {new Date(m.at).toLocaleString()} · {m.status} · {m.subject} ·{" "}
                {m.recipients.join(", ")}
              </p>
            ))}
          </div>
        </details>
      )}
    </details>
  );
}
