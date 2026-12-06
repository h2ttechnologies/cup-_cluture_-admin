"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Loader2, Printer, Receipt } from "lucide-react";
import type { Live } from "./admin-app";
import { api, buildTableBills, formatPrice, statusLabel, timeAgo, type TableBill } from "./lib";
import { printTableBill } from "./print";
import { Empty, PageHead, Pill, Skeleton, useConfirm, useToast } from "./ui";

const METHODS = ["Cash", "UPI", "Card"];

/**
 * One running bill per table: every unpaid dine-in order from today at that table,
 * merged into one list of items and one total. Settling marks all of them paid.
 */
export function TableBills({ live }: { live: Live }) {
  const { orders, loaded, refresh, go } = live;
  const bills = useMemo(() => buildTableBills(orders), [orders]);
  const total = bills.reduce((s, b) => s + b.due, 0);

  return (
    <>
      <PageHead title="Table bills" subtitle="Each table’s orders for the same customer (same mobile number or name) added up into one bill. Settle it when they pay." />
      {!loaded ? <Skeleton rows={3} /> : bills.length ? (
        <>
          <p className="muted small bills-summary">{bills.length} open bill{bills.length === 1 ? "" : "s"} · {formatPrice(total)} still to collect</p>
          <div className="bill-grid">{bills.map((b) => <BillCard key={b.key} bill={b} onDone={refresh} onOpenOrders={() => go("orders")} />)}</div>
        </>
      ) : <Empty icon={<Receipt size={22} />} title="No open table bills">When a dine-in table orders, its unpaid orders show up here as one bill.</Empty>}
    </>
  );
}

function BillCard({ bill, onDone, onOpenOrders }: { bill: TableBill; onDone: () => Promise<void>; onOpenOrders: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [method, setMethod] = useState("Cash");
  const [busy, setBusy] = useState(false);

  async function settle() {
    const unpaid = bill.orders.filter((o) => o.payment_status !== "paid");
    const warn = bill.inProgress ? ` ${bill.inProgress} order${bill.inProgress === 1 ? " is" : "s are"} still being prepared; they stay open in Orders.` : "";
    if (!(await confirm(`Settle Table ${bill.number}?`, `Mark ${unpaid.length} unpaid order${unpaid.length === 1 ? "" : "s"} as paid by ${method}: ${formatPrice(bill.due)}.${warn}`, `Paid ${formatPrice(bill.due)}`))) return;
    setBusy(true);
    try {
      for (const o of unpaid) await api("PATCH", "", { resource: "orders", id: o.id, payment_status: "paid", payment_method: method });
      toast("ok", `Table ${bill.number} settled · ${formatPrice(bill.due)} by ${method}`);
      await onDone();
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "Could not settle the bill.");
      await onDone();
    } finally { setBusy(false); }
  }

  return (
    <article className="bill-card">
      <header className="bill-head">
        <div className="ticket-where is-table"><small>Table</small><strong>{bill.number}</strong></div>
        <div className="grow">
          <strong>Table {bill.number}{bill.area ? ` · ${bill.area}` : ""}</strong>
          <small>{bill.customer || "Guest"}{bill.phone ? ` · ${bill.phone}` : ""} · {bill.orders.length} order{bill.orders.length === 1 ? "" : "s"}</small>
        </div>
        <div className="bill-total"><span>{bill.due > 0 ? "To pay" : "All paid"}</span><strong>{formatPrice(bill.due > 0 ? bill.due : bill.total)}</strong></div>
      </header>

      <ul className="bill-orders">
        {bill.orders.map((o) => (
          <li key={o.id}>
            <button className="link-strong" onClick={onOpenOrders}>{o.order_number}</button>
            <span className="muted small">{timeAgo(o.created_at)}</span>
            <Pill status={o.status}>{statusLabel(o.status)}</Pill>
            <b className={o.payment_status === "paid" ? "paid-text" : ""}>{formatPrice(o.total_amount)}{o.payment_status === "paid" ? " ✓" : ""}</b>
          </li>
        ))}
      </ul>

      <ul className="bill-items">
        {bill.items.map((i) => <li key={`${i.name}|${i.unit_price}`}><b>{i.quantity}×</b><span>{i.name}</span><em>{formatPrice(i.unit_price * i.quantity)}</em></li>)}
      </ul>

      <div className="totals bill-totals">
        <div><span>Subtotal</span><span>{formatPrice(bill.subtotal)}</span></div>
        {bill.tax > 0 && <div><span>Tax</span><span>{formatPrice(bill.tax)}</span></div>}
        {bill.discount > 0.5 && <div><span>Discount</span><span>−{formatPrice(bill.discount)}</span></div>}
        <div className="grand"><span>Total</span><span>{formatPrice(bill.total)}</span></div>
        {bill.paid > 0 && <div className="paid-text"><span>Paid so far</span><span>−{formatPrice(bill.paid)}</span></div>}
        {bill.paid > 0 && <div className="grand"><span>Balance to pay</span><span>{formatPrice(bill.due)}</span></div>}
      </div>

      {bill.inProgress > 0 && <div className="banner">{bill.inProgress} order{bill.inProgress === 1 ? " is" : "s are"} still being prepared.</div>}

      <footer className="bill-foot">
        <div className="segmented">{METHODS.map((m) => <button key={m} className={method === m ? "active" : ""} onClick={() => setMethod(m)}>{m}</button>)}</div>
        <div className="bill-actions">
          <button className="btn btn-ghost" onClick={() => printTableBill(bill)}><Printer size={15} /> Print bill</button>
          <button className="btn btn-primary" onClick={settle} disabled={busy || bill.due <= 0}>{busy ? <><Loader2 size={15} className="spin" /> Saving…</> : bill.due <= 0 ? <><CheckCircle2 size={15} /> All paid</> : <><CheckCircle2 size={15} /> Mark paid · {formatPrice(bill.due)}</>}</button>
        </div>
      </footer>
    </article>
  );
}
