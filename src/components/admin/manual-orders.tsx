"use client";

import { useEffect, useMemo, useState } from "react";
import { Ban, ChefHat, ClipboardList, Printer } from "lucide-react";
import type { Live } from "./admin-app";
import { ACTIVE_ORDER, buildTableBills, formatPrice, isAdminOrder, localDay, nextOrderStep, tableKey, type Row } from "./lib";
import { NewOrder } from "./new-order";
import { OrderDetail, OrderTicket } from "./orders";
import { printKitchenTicket, printReceipt } from "./print";
import { Chips, Drawer, Empty, PageHead, Switch, useConfirm, useToast } from "./ui";

type Show = "active" | "done" | "all";

/** Counter, walk-in and phone orders: create them here and see today's manual orders below. */
export function ManualOrders({ live }: { live: Live }) {
  const { orders, refresh, updateOrder } = live;
  const toast = useToast();
  const confirm = useConfirm();
  const [show, setShow] = useState<Show>("active");
  const [openId, setOpenId] = useState<string | null>(null);
  // Print the bill as soon as a manual order is created. Saved per device.
  const [printOnCreate, setPrintOnCreate] = useState(true);
  useEffect(() => { try { setPrintOnCreate(localStorage.getItem("cc-admin-print-on-create") !== "off"); } catch {} }, []);
  function togglePrint(v: boolean) { setPrintOnCreate(v); try { localStorage.setItem("cc-admin-print-on-create", v ? "on" : "off"); } catch {} }

  const today = localDay(new Date());
  const manualToday = useMemo(() => orders.filter((o) => isAdminOrder(o) && localDay(o.created_at) === today).sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at)), [orders, today]);
  const list = manualToday.filter((o) => (show === "all" ? true : show === "active" ? ACTIVE_ORDER(o) : o.status === "Delivered"));
  const valid = manualToday.filter((o) => o.status !== "Cancelled");
  const sales = valid.reduce((s, o) => s + Number(o.total_amount), 0);
  const open = orders.find((o) => o.id === openId) || null;
  const billByKey = useMemo(() => new Map(buildTableBills(orders).map((b) => [b.key, b])), [orders]);

  async function created(order: Row) {
    toast("ok", `Order ${order.order_number} created${printOnCreate ? " · printing bill" : ""}`);
    if (printOnCreate) printReceipt(order);
    await refresh();
  }

  async function cancel(order: Row) {
    if (await confirm(`Cancel ${order.order_number}?`, "The order will be marked as cancelled and left out of sales.", "Cancel order", true)) await updateOrder(order.id, { status: "Cancelled" });
  }

  return (
    <>
      <PageHead title="Manual orders" subtitle="Counter, walk-in and phone orders. Tap items, choose how they’re paying, and create the order."
        actions={<label className="print-switch"><Switch checked={printOnCreate} onChange={togglePrint} label="Print bill after creating" /><span>Print bill after creating</span></label>} />

      <NewOrder inline open onClose={() => {}} onCreated={created} />

      <section className="manual-today">
        <header className="card-head">
          <div><h2><ClipboardList size={17} /> Today’s manual orders</h2><p>{valid.length} order{valid.length === 1 ? "" : "s"} · {formatPrice(sales)}</p></div>
          <Chips value={show} onChange={setShow} options={[
            { id: "active", label: "In progress", count: manualToday.filter(ACTIVE_ORDER).length },
            { id: "done", label: "Completed", count: manualToday.filter((o) => o.status === "Delivered").length },
            { id: "all", label: "All", count: manualToday.length },
          ]} />
        </header>
        {list.length ? (
          <div className="ticket-grid">
            {list.map((o) => <OrderTicket key={o.id} order={o} onOpen={() => setOpenId(o.id)} onUpdate={(u) => updateOrder(o.id, u)} tableBill={o.order_type === "Dine In" ? billByKey.get(tableKey(o.table_number)) : undefined} onTableBill={() => live.go("bills")} />)}
          </div>
        ) : <Empty icon={<ClipboardList size={22} />} title={manualToday.length ? "Nothing here" : "No manual orders yet today"}>{manualToday.length ? "Try another tab." : "Orders you create above appear here."}</Empty>}
      </section>

      <Drawer open={!!open} onClose={() => setOpenId(null)} title={open ? `Order ${open.order_number}` : ""} subtitle={open ? new Date(open.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : ""}
        footer={open && <>
          {open.status !== "Cancelled" && open.status !== "Delivered" && <button className="btn btn-ghost danger-text" onClick={() => cancel(open)}><Ban size={15} /> Cancel order</button>}
          <button className="btn btn-ghost" onClick={() => printKitchenTicket(open)}><ChefHat size={15} /> Kitchen ticket</button>
          <button className="btn btn-ghost" onClick={() => printReceipt(open)}><Printer size={15} /> Print bill</button>
          {nextOrderStep(open) && <button className="btn btn-primary" onClick={() => updateOrder(open.id, { status: nextOrderStep(open)!.status })}>{nextOrderStep(open)!.label}</button>}
        </>}>
        {open && <OrderDetail order={open} onUpdate={(u) => updateOrder(open.id, u)} />}
      </Drawer>
    </>
  );
}
