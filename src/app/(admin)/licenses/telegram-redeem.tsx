"use client";

import { useState } from "react";
import { Button, Card, CardContent, Input, Label } from "@/design-system";
import { authFetch } from "@/lib/auth/client";

export function TelegramRedeem() {
	const [code, setCode] = useState("");
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState("");
	async function redeem() {
		setBusy(true);
		try {
			const res = await authFetch("/api/licenses/redeem", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ code }),
			});
			if (res.status === 204) {
				setCode("");
				setMessage("Kode berhasil ditukar. Periksa bot Telegram Anda.");
			} else {
				setMessage(res.status === 503 ? "Layanan belum tersedia." : "Kode tidak berlaku, sudah dipakai, atau akun tidak sesuai.");
			}
		} catch {
			setMessage("Koneksi gagal. Periksa status di Telegram.");
		} finally {
			setBusy(false);
		}
	}
	return <Card>
		<CardContent className="space-y-3 py-5">
			<Label htmlFor="telegram-redeem">Tukar kode Telegram</Label>
			<p className="text-sm text-fg-muted">Kode sekali pakai berlaku 10 menit sejak dibuat. Setelah itu kode hangus. Untuk kode pelanggan baru diperlukan pembelian ulang. Pembayaran belum dibuka.</p>
			<div className="flex gap-2">
				<Input id="telegram-redeem" autoComplete="off" placeholder="A888-U999" maxLength={9} disabled={busy} value={code} onChange={e => setCode(e.target.value.trim().toUpperCase())} />
				<Button type="button" disabled={busy || !/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code)} onClick={redeem}>{busy ? "Memeriksa…" : "Tukar"}</Button>
			</div>
			<p role="status" className="text-sm text-fg-muted">{message}</p>
		</CardContent>
	</Card>;
}
