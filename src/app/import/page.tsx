"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { gql, ME_QUERY, type Me } from "@/lib/client"; import { Badge, Button, Card } from "@/components/ui/primitives"; import { Shell, Toast } from "@/components/shell";
type ImportRow = { id: string; fileName: string; totalRows: number; processedRows: number; successfulRows: number; failedRows: number; status: string; errorSummary: string | null; createdAt: string;
  errors: { id: string; rowNumber: number; rawRow: string; errorMessage: string }[] };
const LIST = `query{ imports{ id fileName totalRows processedRows successfulRows failedRows status errorSummary createdAt errors{ id rowNumber rawRow errorMessage } } }`;
export default function ImportPage() {
  const [me, setMe] = useState<Me | null>(null); const [imports, setImports] = useState<ImportRow[]>([]);
  const [toast, setToast] = useState<string | null>(null); const [uploading, setUploading] = useState(false);
  const [selected, setSelected] = useState<string | null>(null); const fileRef = useRef<HTMLInputElement>(null);
  const load = useCallback(() => gql<{ imports: ImportRow[] }>(LIST).then((d) => setImports(d.imports)).catch(() => {}), []);
  useEffect(() => { gql<{ me: Me }>(ME_QUERY).then((d) => setMe(d.me)); load();
    const t = setInterval(load, 2000); return () => clearInterval(t); }, [load]);
  const upload = async (file: File) => { setUploading(true);
    try {
      const res = await fetch("/api/imports", { method: "POST", headers: { "x-file-name": file.name, "Content-Type": "text/csv" }, body: file });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Upload failed");
      setToast("Upload received. Import is processing…"); load();
    } catch (e) { setToast((e as Error).message); } finally { setUploading(false); setTimeout(() => setToast(null), 5000); } };
  const canUpload = me && me.role !== "VIEWER";
  const detail = imports.find((i) => i.id === selected);
  return <Shell>
    <h1 className="mb-1 text-2xl font-bold">Import Sales CSV</h1>
    <p className="mb-5 text-sm text-muted-foreground">Expected columns: Order ID, Customer Name, Product, Category, Quantity, Amount, Order Date, Status. Large files (50,000 rows) are processed in batches with real progress.</p>
    <Card className="mb-6">
      {canUpload ? <>
        <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <Button disabled={uploading} onClick={() => fileRef.current?.click()}>{uploading ? "Uploading…" : "Choose CSV and import"}</Button>
      </> : <p className="text-sm text-muted-foreground">Your Viewer role can see imports but cannot upload files. Ask an admin for Member access.</p>}
    </Card>
    <div className="space-y-3">
      {imports.length === 0 && <Card className="text-center text-muted-foreground">No imports yet.</Card>}
      {imports.map((i) => { const pct = i.totalRows ? Math.round((i.processedRows / Math.max(i.totalRows, i.processedRows)) * 100) : (i.status === "COMPLETED" ? 100 : 0);
        return <Card key={i.id}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-medium">{i.fileName} <Badge>{i.status}</Badge></div>
            <div className="text-xs text-muted-foreground">{new Date(i.createdAt).toLocaleString()}</div>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${i.status === "COMPLETED" ? 100 : pct}%` }} /></div>
          <div className="mt-2 flex flex-wrap gap-4 text-sm text-muted-foreground">
            <span>Processed: {i.processedRows.toLocaleString()}</span><span>Imported: {i.successfulRows.toLocaleString()}</span>
            <span>Failed: {i.failedRows.toLocaleString()}</span><span>{i.status === "COMPLETED" ? 100 : pct}%</span>
          </div>
          {i.errorSummary && <p className="mt-1 text-sm text-amber-600">{i.errorSummary}</p>}
          <div className="mt-3 flex gap-2">
            {i.failedRows > 0 && <><Button variant="outline" onClick={() => setSelected(selected === i.id ? null : i.id)}>View rejected rows</Button>
            <a href={`/api/imports/${i.id}/errors`}><Button variant="outline">Download rejected CSV</Button></a></>}
            {(i.status === "PROCESSING" || i.status === "PENDING") && canUpload &&
              <Button variant="destructive" onClick={async () => { if (confirm("Cancel this import? Rows already imported will stay.")) { await gql(`mutation($id:ID!){ cancelImport(id:$id){ id } }`, { id: i.id }); load(); } }}>Cancel import</Button>}
          </div>
          {detail?.id === i.id && <div className="mt-3 max-h-64 overflow-auto rounded-md border border-border">
            <table className="w-full text-xs"><thead className="bg-muted/50"><tr><th className="px-2 py-1 text-left">Row</th><th className="px-2 py-1 text-left">Error</th><th className="px-2 py-1 text-left">Raw row</th></tr></thead>
            <tbody>{detail.errors.map((e) => <tr key={e.id} className="border-t border-border/60"><td className="px-2 py-1">{e.rowNumber}</td><td className="px-2 py-1 text-red-600">{e.errorMessage}</td><td className="px-2 py-1 font-mono">{e.rawRow}</td></tr>)}</tbody></table>
            {i.failedRows > detail.errors.length && <p className="p-2 text-xs text-muted-foreground">Showing first {detail.errors.length} of {i.failedRows}. Download the CSV for all.</p>}
          </div>}
        </Card>; })}
    </div>
    <Toast message={toast} />
  </Shell>;
}
