"use client";

import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import type { Eligibility } from "@/types/driver";
import type { Page } from "@/types/common";
import { ExpiryBadge } from "@/components/badges/expiry-badge";
import { StatusBadge, statusValues, type StatusKind } from "@/components/badges/status-badge";
import { DataTable } from "@/components/data/data-table";
import { MaskedValue } from "@/components/data/masked-value";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { ReasonDialog } from "@/components/dialogs/reason-dialog";
import { DocumentCard } from "@/components/documents/document-card";
import { RequirementsChecklist } from "@/components/documents/requirements-checklist";
import { FileUploadField, type PickedFile } from "@/components/forms/file-upload-field";
import { Button } from "@/components/ui/button";

/**
 * P4 building blocks with sample props (dev-only `/design-system`). Static
 * data: this page has no session, so it never calls a service.
 */
const DAY = 86_400_000;
const NOW = Date.parse("2026-11-23T12:00:00Z");
const inDays = (n: number) => new Date(NOW + n * DAY).toISOString();

const KINDS: StatusKind[] = [
  "fleetAccount",
  "agreement",
  "account",
  "driverVerification",
  "credential",
  "requirement",
  "vehicleApproval",
  "vehicleOperational",
  "ride",
  "settlement",
  "driverPayout",
  "discrepancy",
  "document",
  "sos",
  "supportThread",
  "changeRequest",
];

const ELIGIBILITY: Eligibility = {
  eligible: false,
  requirements: [
    { options: ["DRIVING_LICENCE"], state: "OK", documentId: "DOC-80100" },
    { options: ["TVDE_CERTIFICATE"], state: "EXPIRED", documentId: "DOC-80101" },
    { options: ["ID_CARD", "RESIDENCE_PERMIT"], state: "OK", documentId: "DOC-80102" },
    { options: ["CRIMINAL_RECORD"], state: "REJECTED", documentId: "DOC-80103" },
    { options: ["NIF_PROOF"], state: "PENDING", documentId: "DOC-80104" },
    { options: ["IBAN_PROOF"], state: "MISSING" },
  ],
};

type Row = {
  id: string;
  name: string;
  plate: string;
  status: "APPROVED" | "PENDING_REVIEW" | "REJECTED";
};
const ROWS: Row[] = [
  { id: "VEH-5000", name: "Toyota Corolla", plate: "AA-12-BB", status: "APPROVED" },
  { id: "VEH-5030", name: "Tesla Model 3", plate: "BC-34-DE", status: "PENDING_REVIEW" },
  { id: "VEH-5032", name: "Dacia Jogger", plate: "12-FG-34", status: "REJECTED" },
];
const COLUMNS: ColumnDef<Row, unknown>[] = [
  { id: "id", accessorKey: "id", header: "ID" },
  { id: "name", accessorKey: "name", header: "Vehicle", enableSorting: true },
  { id: "plate", accessorKey: "plate", header: "Plate" },
  {
    id: "status",
    header: "Approval",
    cell: ({ row }) => <StatusBadge kind="vehicleApproval" value={row.original.status} />,
  },
];

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border p-5">
      <h2 className="text-card-title">{title}</h2>
      {children}
    </section>
  );
}

export function FleetBlocksGallery() {
  const [file, setFile] = useState<PickedFile | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState(false);
  const [sort, setSort] = useState("");
  const page: Page<Row> = { items: ROWS, page: 1, pageSize: 25, total: ROWS.length };

  return (
    <div className="flex flex-col gap-6" data-testid="fleet-blocks">
      <h1 className="text-page-title">Fleet building blocks (P4)</h1>

      <Block title="StatusBadge — every status of doc §8">
        <div className="grid gap-3">
          {KINDS.map((kind) => (
            <div key={kind} className="flex flex-wrap items-center gap-2">
              <span className="text-caption w-40 font-mono text-muted-foreground">{kind}</span>
              {statusValues(kind).map((v) => (
                <StatusBadge key={v} kind={kind} value={v as never} />
              ))}
            </div>
          ))}
        </div>
      </Block>

      <Block title="ExpiryBadge and MaskedValue">
        <div className="flex flex-wrap gap-4">
          <ExpiryBadge now={NOW} expiresAt={inDays(200)} />
          <ExpiryBadge now={NOW} expiresAt={inDays(12)} />
          <ExpiryBadge now={NOW} expiresAt={inDays(-3)} />
          <ExpiryBadge now={NOW} />
        </div>
        <div className="flex flex-wrap items-center gap-6 text-sm">
          <span>
            IBAN:{" "}
            <MaskedValue kind="iban" label="IBAN" value="PT50000201231234567890154" revealable />
          </span>
          <span>
            NIF: <MaskedValue kind="nif" label="NIF" value="123456789" revealable />
          </span>
          <span>
            Phone (list, not revealable):{" "}
            <MaskedValue kind="phone" label="Phone" value="+351912345678" />
          </span>
        </div>
      </Block>

      <Block title="FileUploadField">
        <div className="max-w-md">
          <FileUploadField value={file} onChange={setFile} />
        </div>
      </Block>

      <Block title="DocumentCard — missing, pending, expiring, rejected">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <DocumentCard type="IBAN_PROOF" onUpload={() => undefined} />
          <DocumentCard
            type="NIF_PROOF"
            document={{ id: "DOC-80104", status: "PENDING", submittedAt: inDays(-1) }}
            onPreview={() => undefined}
            onUpload={() => undefined}
          />
          <DocumentCard
            type="INSURANCE"
            document={{
              id: "DOC-80700",
              status: "APPROVED",
              submittedAt: inDays(-300),
              expiresAt: inDays(12),
            }}
            onPreview={() => undefined}
            onUpload={() => undefined}
          />
          <DocumentCard
            type="CRIMINAL_RECORD"
            document={{
              id: "DOC-80103",
              status: "REJECTED",
              submittedAt: inDays(-4),
              expiresAt: inDays(300),
              rejectionReason: "Registo criminal com mais de 3 meses.",
            }}
            onPreview={() => undefined}
            onUpload={() => undefined}
          />
        </div>
      </Block>

      <Block title="RequirementsChecklist">
        <div className="max-w-xl">
          <RequirementsChecklist
            query={{
              data: ELIGIBILITY,
              isPending: false,
              isError: false,
              error: null,
              refetch: () => undefined,
            }}
            description="Ana Ferreira — DRV-20425"
            onFix={() => undefined}
          />
        </div>
      </Block>

      <Block title="DataTable (list-page template), ConfirmDialog, ReasonDialog">
        <DataTable
          tableId="design-vehicles"
          caption="Sample vehicles"
          columns={COLUMNS}
          data={page}
          isPending={false}
          sort={sort}
          onSortChange={setSort}
          pageSize={25}
          onPageChange={() => undefined}
          onPageSizeChange={() => undefined}
          getRowId={(r) => r.id}
          mobileCard={(r) => (
            <div className="flex items-center justify-between">
              <span>{r.name}</span>
              <StatusBadge kind="vehicleApproval" value={r.status} />
            </div>
          )}
        />
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setConfirm(true)}>
            Confirm dialog
          </Button>
          <Button variant="destructive" onClick={() => setReason(true)}>
            Reason dialog
          </Button>
        </div>
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title="Mark payout as paid?"
          description="€ 412,00 to Ana Ferreira."
          onConfirm={() => new Promise((r) => setTimeout(r, 600))}
        />
        <ReasonDialog
          open={reason}
          onOpenChange={setReason}
          title="Deactivate driver"
          destructive
          onConfirm={() => new Promise((r) => setTimeout(r, 600))}
        />
      </Block>
    </div>
  );
}
