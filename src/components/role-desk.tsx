"use client";
import { useMemo, useState } from "react";
import { useStore, PERSONAS } from "@/lib/store";
import { useSync } from "@/lib/api";
import { useCan } from "@/lib/perms";
import { coverage, sections, pending } from "@/lib/follow-ups";
import { nextAction, received } from "@/lib/project-desk";
import { sourceTrades, tradeBalance } from "@/lib/trades";
import { deriveStatus, etaLate, needsBill } from "@/lib/logic";
import { orderQueue } from "@/lib/purchasing";
import Link from "next/link";
export function RoleDesk() {
  const s = useStore(),
    sync = useSync(),
    can = useCan(),
    office = can("office.records"),
    finance = office && can("invoices.approve");
  const uid = PERSONAS[s.persona].personId;
  const storage = "drevark.desk." + sync.tenant?.id + "." + uid;
  const [chosen, select] = useState(() => {
    try {
      return localStorage.getItem(storage) || "";
    } catch {
      return "";
    }
  });
  const today = new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Vancouver"}).format(new Date());
  const views = useMemo(() => {
    type Card = [string, number, string];
    const v: Record<string, Card[]> = {};
    const jobs = s.workOrders.filter((w) => w.kind === "WO");
    const work = jobs.filter((w) => !w.closed);
    const mine = work.filter((w) =>
      w.roles.some(
        (r) =>
          r.personId === uid && !["Complete", "Declined"].includes(r.status),
      ),
    );
    v.Technician = [
      ["My active jobs", mine.length, "/my"],
      ["My jobs on hold", mine.filter((w) => w.onHold).length, "/my"],
      [
        "My parts to order",
        mine
          .flatMap((w) => w.materials)
          .filter((m) => m.personId === uid && orderQueue(m) === "order")
          .length,
        "/my",
      ],
    ];
    if (!office) return v;
    const open = s.projects.filter(
        (p) => !["Done", "Cancelled"].includes(p.status),
      ),
      all = s.projects.filter((p) => p.status !== "Cancelled");
    // Purchasing and quote lists include closed records. Only the late queue filters open jobs.
    const parts = jobs.flatMap((w) => w.materials);
    const due = all
      .flatMap((p) => pending(p, today))
      .filter((x) => x.late || x.missed);
    const reg = all
      .flatMap((p) => p.register || [])
      .filter((x) => ["Open", "Submitted"].includes(x.state));
    const trades = all.flatMap((p) => p.trades || []),
      b = trades.map(tradeBalance);
    const quotes = s.workOrders.filter((w) => w.kind === "QO");
    const sites = work.filter((w) => w.onHold);
    const reports = all.filter((p) => {
      const a = p.progressIssues?.at(-1);
      return a && a.next <= today;
    });
    const approved = s.invoices.filter((i) => i.status === "Sent");
    const missing: Card = [
      "Missing owner or date",
      reg.filter((x) => !x.ownerId || !x.due).length,
      "/projects",
    ];
    const overdue: Card = ["Late follow-ups", due.length, "/projects"];
    const late: Card = [
      "Late deliveries",
      work.reduce((n, w) => n + w.materials.filter(etaLateSafe).length, 0),
      "/purchasing?tab=onorder&late=1",
    ];
    function etaLateSafe(m: (typeof parts)[number]) {
      return m.qty >= 0 && etaLate(m, today);
    }
    const index = new Map(
      s.workOrders.filter((w) => !w.voided).map((w) => [w.id, w]),
    );
    const linked = all.flatMap((p) =>
      sourceTrades(p.woIds.flatMap((id) => index.get(id) ?? [])),
    );
    const scopes: Card = [
      "Subtrade lines",
      linked.length,
      "/projects?desk=Subtrades&filter=Linked",
    ];
    const toPrice: Card = [
      "Unpriced subcontract work",
      linked.filter((x) => !x.quote && x.m.qty !== 0 && !x.m.unitCost).length,
      "/projects?desk=Subtrades&filter=Unpriced",
    ];
    const alerts: Card = [
      "Subtrade alerts",
      b.filter((x) => x.warning).length,
      "/projects?desk=Subtrades&filter=Alerts",
    ];
    const unassigned: Card = [
      "Unassigned jobs",
      work.filter((w) => !w.onHold && deriveStatus(w) === "Unassigned").length,
      "/dispatch",
    ];
    const onhold: Card = ["Jobs on hold", sites.length, "/work-orders"];
    const checks: Card = [
      "Verify before reorder",
      parts.filter((m) => orderQueue(m) === "verify").length,
      "/purchasing?tab=verify",
    ];
    v.Dispatch = [unassigned, onhold, late];
    v.Coordinator = [
      missing,
      overdue,
      ["Client reports due", reports.length, "/projects"],
    ];
    const equipment = open
      .flatMap((p) => p.desk || [])
      .filter((x) => x.kind === "Equipment" && !received(x));
    const followEquipment: Card = [
      "Equipment follow-ups due",
      equipment.filter((x) => (nextAction(x, today)?.date || "9999") <= today)
        .length,
      "/projects?queue=Deliveries",
    ];
    const blockers=open.reduce((n,p)=>n+s.tasks.filter(t=>!t.done && t.woId && p.woIds.includes(t.woId) && t.text.startsWith("Site blocker · ")).length,0);
    v["Project manager"] = [
      ["Site blockers",blockers,"/projects?queue=Blockers"],
      scopes,
      followEquipment,
      [
        "Active & planning",
        open.filter((p) => p.status !== "On hold").length,
        "/projects",
      ],
      overdue,
      alerts,
    ];
    v.Purchasing = [
      followEquipment,
      [
        "Lines to order",
        parts.filter((m) => orderQueue(m) === "order").length,
        "/purchasing",
      ],
      late,
      checks,
    ];
    v.Estimator = [
      [
        "Draft quotes",
        quotes.filter((w) => w.quoteStatus === "Draft").length,
        "/quotes?status=Draft",
      ],
      [
        "Pricing",
        quotes.filter((w) => w.quoteStatus === "Pricing").length,
        "/quotes?status=Pricing",
      ],
      [
        "Awaiting client",
        quotes.filter((w) => w.quoteStatus === "Sent").length,
        "/quotes?status=Sent",
      ],
    ];
    v.Foreman = [
      ["Open site boards", open.length, "/projects?desk=Foreman"],
      onhold,
      [
        "Past due active jobs",
        work.filter(
          (w) => w.due && w.due < today && deriveStatus(w) !== "Complete",
        ).length,
        "/work-orders",
      ],
      late,
    ];
    v["Service & O&M"] = [
      [
        "O&M to review",
        open.filter((p) => coverage(p.followUps || []) < sections.length)
          .length,
        "/projects",
      ],
      [
        "Active PM profiles",
        s.profiles.filter((x) => x.active).length,
        "/maintenance",
      ],
      [
        "Handover configured",
        open.filter((p) => p.handover).length,
        "/projects",
      ],
    ];
    v["Subtrade manager"] = [
      scopes,
      toPrice,
      alerts,
      [
        "Packages due",
        trades.filter((t) => t.due <= today).length,
        "/projects?desk=Subtrades&filter=Due",
      ],
      [
        "Held balances",
        b.filter((x) => x.held > 0).length,
        "/projects?desk=Subtrades&filter=Held",
      ],
    ];
    if (finance) {
      v.Accounting = [
        ["Sent invoices", approved.length, "/invoices?status=Sent"],
        [
          "Supplier bills to check",
          parts.filter((m) => needsBill(m) && !m.reconciledAt).length,
          "/purchasing?tab=invoice",
        ],
        [
          "Subtrades payable",
          b.filter((x) => x.payable > 0).length,
          "/projects?desk=Subtrades&filter=Payable",
        ],
      ];
      v.Owner = [
        ["Open projects", open.length, "/projects"],
        [
          "Missing cost plans",
          open.filter((p) => !p.forecast?.length).length,
          "/projects",
        ],
        [
          "Invoices in review",
          s.invoices.filter((i) => i.status === "Review Reqd").length,
          "/invoices?review=1",
        ],
      ];
    }
    return v;
  }, [s, office, finance, uid, today]);
  const role = [
    chosen,
    {
      dispatcher: "Dispatch",
      coordinator: "Coordinator",
      tech: "Technician",
      manager: "Project manager",
      ceo: "Owner",
    }[s.persona],
    office ? "Coordinator" : "Technician",
  ].find((x) => Object.hasOwn(views, x))!;
  return (
    <section className="card p-3 mb-4 flex flex-wrap items-center gap-3">
      <label className="font-medium">
        My dashboard
        <select
          aria-label="Dashboard view"
          className="field block"
          value={role}
          onChange={(e) => {
            select(e.target.value);
            try {
              localStorage.setItem(storage, e.target.value);
            } catch {}
          }}
        >
          {Object.keys(views).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      {office&&<label className="font-medium">Project workspace<select className="field block max-w-56" aria-label="Open project workspace" value="" onChange={e=>{if(e.target.value)location.assign("/projects?id="+e.target.value+"&view="+encodeURIComponent(({"Accounting":"Cash flow","Purchasing":"Workbook","Foreman":"Site","Subtrade manager":"Subtrades","Service & O&M":"O&M"} as Record<string,string>)[role]||"Lookahead"))}}>
      <option value="">Choose active project</option>{s.projects.filter(p=>!["Cancelled","Done"].includes(p.status)).sort((a,b)=>a.name.localeCompare(b.name)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      {views[role].map(([label, n, href]) => (
        <Link
          href={href}
          className="flex-1 min-w-36 rounded-lg bg-sunken p-3 hover:text-primary"
          key={label}
        >
          <strong className="block text-xl num">{n}</strong>
          <span className="text-sm">{label} →</span>
        </Link>
      ))}
    </section>
  );
}
