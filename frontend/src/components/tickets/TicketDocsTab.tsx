import React, { useMemo, useState } from 'react';
import { Copy, Check, ShieldCheck } from 'lucide-react';

interface TicketDocsTabProps {
  baseUrl: string;
  currentYear: number;
  sampleActiveKey: string;
}

export const TicketDocsTab: React.FC<TicketDocsTabProps> = ({
  baseUrl,
  currentYear,
  sampleActiveKey,
}) => {
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [activeCodeLang, setActiveCodeLang] = useState<'curl' | 'javascript' | 'python' | 'php'>('curl');

  const docsCodeSnippet = useMemo(() => {
    if (activeCodeLang === 'curl') {
      return `# 1. Cek Sisa Stok + Pencarian Multi-Token (?search=modem/zte atau ?q=) + Daftar SN (?includeSn=true)
curl -X GET "${baseUrl}/api/tickets/stock?search=modem/zte&limit=100&offset=0&includeSn=true" \\
  -H "X-API-Key: ${sampleActiveKey}"

# 2. Potong Stok Otomatis (varian tracking='serial' WAJIB kirim kode Serial Number fisik & quantity=1)
curl -X POST "${baseUrl}/api/tickets/consume" \\
  -H "Authorization: Bearer ${sampleActiveKey}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "ticketId": "TCK-${currentYear}-9480",
    "ticketTitle": "Penggantian Perangkat Ruang Operasional",
    "systemName": "Jira Service Management",
    "technicianName": "Budi Santoso",
    "items": [
      { "sku": "ZTEGD1234567", "quantity": 1, "boxKode": "BOX-A-01" }
    ]
  }'

# 3. Kembalikan / Refund Stok Jika Tiket Dibatalkan (butuh izin tickets.refund, respons ok & duplicate)
curl -X POST "${baseUrl}/api/tickets/refund" \\
  -H "Authorization: Bearer ${sampleActiveKey}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "ticketId": "TCK-${currentYear}-9480",
    "reason": "Tiket dibatalkan oleh pelanggan",
    "technicianName": "Budi Santoso",
    "items": [
      { "sku": "ZTEGD1234567", "quantity": 1, "boxKode": "BOX-A-01", "condition": "Baik" }
    ]
  }'`;
    }

    if (activeCodeLang === 'javascript') {
      return `const BASE_URL = '${baseUrl}';
const API_KEY = '${sampleActiveKey}';

// 1. Cek stok varian (mendukung ?search=modem/zte & ?q=, respons { ok, items: [{ tracking, available, boxes }] })
const stockRes = await fetch(\`\${BASE_URL}/api/tickets/stock?search=modem/zte&includeSn=true&limit=100\`, {
  headers: { 'X-API-Key': API_KEY }
});
const stockData = await stockRes.json(); // { ok: true, items: [...] }

// 2. Potong stok (varian tracking === 'serial' wajib kirim kode SN fisik & quantity: 1)
const consumeRes = await fetch(\`\${BASE_URL}/api/tickets/consume\`, {
  method: 'POST',
  headers: {
    'Authorization': \`Bearer \${API_KEY}\`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    ticketId: 'TCK-${currentYear}-9480',
    ticketTitle: 'Penggantian Perangkat Ruang Operasional',
    systemName: 'Zendesk IT Support',
    technicianName: 'Budi Santoso',
    items: [{ sku: 'ZTEGD1234567', quantity: 1, boxKode: 'BOX-A-01' }]
  })
});
const consumeData = await consumeRes.json(); // { ok: true, duplicate: false, ... }

// 3. Kembalikan stok bila tiket batal (perlu izin tickets.refund)
const refundRes = await fetch(\`\${BASE_URL}/api/tickets/refund\`, {
  method: 'POST',
  headers: {
    'Authorization': \`Bearer \${API_KEY}\`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    ticketId: 'TCK-${currentYear}-9480',
    reason: 'Tiket dibatalkan pelanggan',
    items: [{ sku: 'ZTEGD1234567', quantity: 1, boxKode: 'BOX-A-01', condition: 'Baik' }]
  })
});
const refundData = await refundRes.json(); // { ok: true, duplicate: false, ... }`;
    }

    if (activeCodeLang === 'python') {
      return `import requests

BASE_URL = "${baseUrl}"
HEADERS = {
    "X-API-Key": "${sampleActiveKey}",
    "Content-Type": "application/json",
}

# 1. Cek sisa stok multi-token (?search=modem/zte) beserta daftar SN aktif
stock = requests.get(
    f"{BASE_URL}/api/tickets/stock",
    headers=HEADERS,
    params={"search": "modem/zte", "limit": 100, "includeSn": "true"},
)
print(stock.json())  # {"ok": True, "items": [...]}

# 2. Potong stok otomatis (varian tracking='serial' wajib SN fisik & quantity=1; retry-safe -> duplicate: True)
res = requests.post(
    f"{BASE_URL}/api/tickets/consume",
    headers=HEADERS,
    json={
        "ticketId": "TCK-${currentYear}-9480",
        "ticketTitle": "Penggantian Perangkat Ruang Operasional",
        "systemName": "GLPI Helpdesk",
        "technicianName": "Budi Santoso",
        "items": [{"sku": "ZTEGD1234567", "quantity": 1, "boxKode": "BOX-A-01"}],
    },
)
print(res.status_code, res.json())

# 3. Kembalikan stok jika tiket dibatalkan
refund = requests.post(
    f"{BASE_URL}/api/tickets/refund",
    headers=HEADERS,
    json={
        "ticketId": "TCK-${currentYear}-9480",
        "reason": "Tiket dibatalkan pelanggan",
        "items": [{"sku": "ZTEGD1234567", "quantity": 1, "boxKode": "BOX-A-01", "condition": "Baik"}],
    },
)
print(refund.status_code, refund.json())`;
    }

    return `<?php
$baseUrl = "${baseUrl}";
$apiKey  = "${sampleActiveKey}";

// 1. Potong stok otomatis (varian serial wajib kirim kode SN fisik & quantity=1; idempoten pada ticketId sama)
$payload = json_encode([
    "ticketId"       => "TCK-${currentYear}-9480",
    "ticketTitle"    => "Penggantian Perangkat Ruang Operasional",
    "systemName"     => "Aplikasi Ticketing Internal",
    "technicianName" => "Budi Santoso",
    "items"          => [
        ["sku" => "ZTEGD1234567", "quantity" => 1, "boxKode" => "BOX-A-01"]
    ]
]);

$ch = curl_init("$baseUrl/api/tickets/consume");
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST           => true,
    CURLOPT_POSTFIELDS     => $payload,
    CURLOPT_HTTPHEADER     => [
        "X-API-Key: $apiKey",
        "Content-Type: application/json"
    ]
]);
$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$data = json_decode($response, true);
// Periksa $httpCode === 200 && !empty($data['ok']) (error membawa $data['code'] & $data['retryable'])`;
  }, [activeCodeLang, baseUrl, currentYear, sampleActiveKey]);

  const handleCopyDocsSnippet = () => {
    navigator.clipboard.writeText(docsCodeSnippet);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 2000);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-6 text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Dokumentasi REST API &amp; Integrasi Web Eksternal
          </h2>
          <p className="text-slate-500 dark:text-slate-400 mt-0.5">
            Panduan lengkap di <code className="font-mono text-slate-700 dark:text-slate-200">docs/INTEGRASI_TIKET.md</code> · Base URL: <code className="font-mono text-emerald-700 dark:text-emerald-400">{baseUrl}</code>
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Header: X-API-Key / Bearer · Rate Limited</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 font-mono font-bold text-white bg-emerald-600 rounded text-[11px]">
              GET
            </span>
            <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
              /api/tickets/stock
            </span>
          </div>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            Membaca daftar SKU varian (<code className="font-mono">available</code>, <code className="font-mono">tracking</code>, <code className="font-mono">boxes</code>) beserta pencarian multi-token (<code className="font-mono">?search=modem/zte</code>) dan daftar SN aktif. Izin wajib: <code className="font-mono font-semibold">inventory.read</code>.
          </p>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 space-y-0.5 pt-1">
            <div>?search=&lt;teks&gt; / ?q=&lt;teks&gt; &amp; ?sku=&lt;kode&gt;</div>
            <div>?includeSn=true&amp;snLimit=100 · ekspos SN aktif</div>
            <div>?limit=100&amp;offset=0 · respons ok: true</div>
          </div>
        </div>

        <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 font-mono font-bold text-white bg-blue-600 rounded text-[11px]">
              POST
            </span>
            <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
              /api/tickets/consume
            </span>
          </div>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            Potong stok atomik dengan pemilihan <code className="font-mono">boxKode</code>, penegakan SN wajib untuk varian <code className="font-mono">serial</code>, dan idempotensi <code className="font-mono">ticketId</code>. Izin wajib: <code className="font-mono font-semibold">tickets.consume</code>.
          </p>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 space-y-0.5 pt-1">
            <div>1. Varian serial → wajib SN (item.kode_id, qty=1)</div>
            <div>2. Varian quantity → prefix_id / TIPE-&lt;id&gt; / nama</div>
            <div>Retry ticketId sama → 200 ok: true, duplicate: true</div>
          </div>
        </div>

        <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 font-mono font-bold text-white bg-amber-600 rounded text-[11px]">
              POST
            </span>
            <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
              /api/tickets/refund
            </span>
          </div>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            Mengembalikan stok dari tiket yang dibatalkan (SN fisik maupun non-SN) ke box tujuan secara atomik &amp; idempoten (<code className="font-mono">ok</code>, <code className="font-mono">duplicate</code>). Izin wajib: <code className="font-mono font-semibold">tickets.refund</code>.
          </p>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 space-y-0.5 pt-1">
            <div>Field opsional: reason, boxKode, condition</div>
            <div>Condition: Baru | Baik | Perlu Perbaikan | Rusak</div>
            <div>Ledger: EXTERNAL_TICKET_REFUND (MASUK)</div>
          </div>
        </div>
      </div>

      <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {([
              { id: 'curl', label: 'cURL' },
              { id: 'javascript', label: 'JavaScript' },
              { id: 'python', label: 'Python' },
              { id: 'php', label: 'PHP' },
            ] as const).map(lang => (
              <button
                key={lang.id}
                type="button"
                onClick={() => setActiveCodeLang(lang.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-mono whitespace-nowrap ${
                  activeCodeLang === lang.id
                    ? 'bg-slate-900 dark:bg-emerald-600 text-white font-bold'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleCopyDocsSnippet}
            className="px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            {copiedSnippet ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedSnippet ? 'Tersalin' : 'Salin Contoh Kode'}</span>
          </button>
        </div>

        <pre className="p-3.5 bg-slate-950 text-slate-100 rounded-lg font-mono text-[11px] overflow-x-auto leading-relaxed border border-slate-800">
          {docsCodeSnippet}
        </pre>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
            <tr>
              <th className="py-2.5 px-3">Kode HTTP &amp; Error</th>
              <th className="py-2.5 px-3">Arti</th>
              <th className="py-2.5 px-3">Penanganan di Aplikasi Eksternal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
            <tr>
              <td className="py-2 px-3 font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                200 OK
              </td>
              <td className="py-2 px-3">Berhasil (<code className="font-mono">ok: true</code>) atau replay idempoten aman</td>
              <td className="py-2 px-3">
                Simpan <code className="font-mono">activityIds</code>; periksa <code className="font-mono">duplicate: true</code> pada retry jaringan.
              </td>
            </tr>
            <tr>
              <td className="py-2 px-3 font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">
                400 Bad Request
              </td>
              <td className="py-2 px-3">
                <code className="font-mono">VALIDATION_ERROR</code>, <code className="font-mono">SERIAL_REQUIRED</code>, <code className="font-mono">SERIAL_QUANTITY_INVALID</code>, <code className="font-mono">INVALID_BOX</code>
              </td>
              <td className="py-2 px-3">Varian <code className="font-mono">tracking: &quot;serial&quot;</code> wajib kirim kode SN fisik &amp; <code className="font-mono">quantity: 1</code>.</td>
            </tr>
            <tr>
              <td className="py-2 px-3 font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                401 / 403
              </td>
              <td className="py-2 px-3">
                <code className="font-mono">UNAUTHORIZED</code> / <code className="font-mono">FORBIDDEN</code> (API Key tidak valid, kedaluwarsa, atau izin kurang)
              </td>
              <td className="py-2 px-3">
                Periksa status, kedaluwarsa, serta scope <code className="font-mono">inventory.read</code>, <code className="font-mono">tickets.consume</code>, <code className="font-mono">tickets.refund</code>.
              </td>
            </tr>
            <tr>
              <td className="py-2 px-3 font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                404 Not Found
              </td>
              <td className="py-2 px-3"><code className="font-mono">SKU_NOT_FOUND</code> (SKU atau Serial Number tidak terdaftar/nonaktif)</td>
              <td className="py-2 px-3">Sinkronkan ulang daftar SKU dari <code className="font-mono">GET /api/tickets/stock</code>.</td>
            </tr>
            <tr>
              <td className="py-2 px-3 font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">
                409 Conflict
              </td>
              <td className="py-2 px-3"><code className="font-mono">OUT_OF_STOCK</code> (stok tersedia kurang atau SN sudah keluar/dipesan/rusak)</td>
              <td className="py-2 px-3">Pilih SN aktif lain atau box lain sebelum mengirim ulang tiket.</td>
            </tr>
            <tr>
              <td className="py-2 px-3 font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">
                429 Too Many Requests
              </td>
              <td className="py-2 px-3"><code className="font-mono">RATE_LIMITED</code> (<code className="font-mono">retryable: true</code>)</td>
              <td className="py-2 px-3">
                Tunggu sesuai header <code className="font-mono">Retry-After</code> atau field <code className="font-mono">retryAfterSeconds</code>.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
