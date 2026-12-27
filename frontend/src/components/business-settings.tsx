"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Clock3, Copy, ImagePlus, Palette, Plus, Printer, QrCode, Save, Scissors, Trash2, Users, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { api, defaultShopSettings, formatMoney, getAuthUser, loadCustomServices, loadCustomStaff, loadSettings, type Service, type ShopSettings, type Staff } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TimePicker12h } from "@/components/ui/time-picker-12h";

const colors = ["#f97316", "#38bdf8", "#a78bfa", "#34d399", "#fb7185", "#facc15"];
const emptyService = (): Omit<Service, "id"> => ({ name: "", duration_minutes: 30, price: "", description: "", category: "Hairstyle", is_active: true, image_url: "" });

export function BusinessSettings() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"hours" | "services" | "staff" | "qr">("hours");
  const [qrBookingUrl, setQrBookingUrl] = useState("");
  const [qrCopied, setQrCopied] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") setQrBookingUrl(window.location.origin);
  }, []);
  const [settings, setSettings] = useState<ShopSettings>(defaultShopSettings);
  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [serviceDraft, setServiceDraft] = useState<Omit<Service, "id">>(emptyService());
  const [editingService, setEditingService] = useState<string | null>(null);
  const [staffDraft, setStaffDraft] = useState({ name: "", phone_number: "", email: "", bio: "", chair_number: 1, color: colors[0] });
  const [editingStaff, setEditingStaff] = useState<string | null>(null);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [issuedInvite, setIssuedInvite] = useState<{ name: string; code: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    setIsAdmin(getAuthUser()?.role === "ADMIN");
    setSettings(loadSettings());
    setServices(loadCustomServices());
    setStaff(loadCustomStaff());
    void api.settings().then(setSettings).catch(() => {});
    void api.services().then(setServices).catch(() => {});
    void api.staff().then(setStaff).catch(() => {});
  }, []);

  const notifySaved = () => { setSaved(true); window.setTimeout(() => setSaved(false), 1800); };
  const saveHours = async () => {
    await api.updateSettings(settings);
    await queryClient.invalidateQueries({ queryKey: ["settings"] });
    await queryClient.invalidateQueries({ queryKey: ["availability"] });
    await queryClient.invalidateQueries({ queryKey: ["daily-schedule"] });
    notifySaved();
  };
  const saveService = async () => {
    if (!serviceDraft.name.trim() || Number(serviceDraft.duration_minutes) < 1) return;
    if (editingService) {
      await api.updateService(editingService, serviceDraft);
    } else {
      await api.createService(serviceDraft);
    }
    setServices(await api.services());
    await queryClient.invalidateQueries({ queryKey: ["services"] });
    setServiceDraft(emptyService());
    setEditingService(null);
    notifySaved();
  };
  const chooseServiceImage = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => setServiceDraft((current) => ({ ...current, image_url: String(reader.result ?? "") }));
    reader.readAsDataURL(file);
  };
  const saveStaff = async () => {
    if (!staffDraft.name.trim()) return;
    setStaffError(null);
    try {
      const payload = {
        name: staffDraft.name.trim(),
        phone_number: staffDraft.phone_number.trim(),
        email: staffDraft.email.trim() || null,
        bio: staffDraft.bio,
      };
      if (editingStaff) {
        await api.updateStaff(editingStaff, payload);
      } else {
        const created = await api.createStaff({
          name: payload.name,
          phone_number: payload.phone_number,
          email: payload.email ?? undefined,
          bio: payload.bio,
          specialties: [],
        });
        if (created.invite_code) {
          setIssuedInvite({ name: created.user.name, code: created.invite_code });
        }
      }
      setStaff(await api.staff());
      await queryClient.invalidateQueries({ queryKey: ["staff"] });
      setEditingStaff(null);
      setStaffDraft({ name: "", phone_number: "", email: "", bio: "", chair_number: staff.length + 1, color: colors[0] });
      notifySaved();
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : "Could not save barber.");
    }
  };

  if (isAdmin === null) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-zinc-400">Loading settings...</div>;
  if (!isAdmin) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-zinc-400">Business settings are available to the shop owner only.</div>;
  const tabs = [{ id: "hours", label: "Hours & breaks", icon: Clock3 }, { id: "services", label: "Services & prices", icon: Scissors }, { id: "staff", label: "Staff & chairs", icon: Users }, { id: "qr", label: "Shop QR Code", icon: QrCode }] as const;

  return <main className="min-h-screen bg-[#0d1117] px-4 py-8 text-zinc-100 sm:px-6"><div className="mx-auto max-w-6xl space-y-6">
    <div><p className="text-xs font-mono uppercase tracking-[0.22em] text-orange-400">Admin workspace</p><h1 className="mt-2 text-3xl font-black text-white">Business settings</h1></div>
    <div className="flex flex-wrap gap-2 border-b border-zinc-800 pb-3">{tabs.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => setTab(id)} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${tab === id ? "bg-orange-500/15 text-orange-300" : "text-zinc-400 hover:bg-zinc-900 hover:text-white"}`}><Icon className="h-4 w-4" />{label}</button>)}</div>
    {saved && <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">Saved. Booking availability updates immediately.</div>}
    {tab === "hours" && <Card><CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Clock3 className="h-5 w-5 text-orange-400" />Shop settings &amp; breaks</CardTitle></CardHeader><CardContent className="space-y-6"><div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 text-xs text-zinc-400">Shop opening &amp; closing are controlled live from <strong className="text-zinc-200">Admin Operations</strong> (dynamic 12-hour window from open time, or custom close time).</div><div className="grid gap-4 sm:grid-cols-3"><div><Label>Shop name</Label><Input value={settings.shop_name} onChange={(e) => setSettings({ ...settings, shop_name: e.target.value })} className="mt-2" /></div><div><Label>Booking slot size</Label><select value={settings.slot_duration_minutes} onChange={(e) => setSettings({ ...settings, slot_duration_minutes: Number(e.target.value) })} className="mt-2 h-10 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-sm"><option value={15}>15 minutes</option><option value={30}>30 minutes</option><option value={45}>45 minutes</option><option value={60}>60 minutes</option></select></div><div><Label>Buffer between cuts</Label><select value={settings.buffer_minutes ?? 0} onChange={(e) => setSettings({ ...settings, buffer_minutes: Number(e.target.value) })} className="mt-2 h-10 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-sm"><option value={0}>None (0 min)</option><option value={5}>5 minutes</option><option value={10}>10 minutes</option><option value={15}>15 minutes</option></select></div></div><div className="max-w-xs"><Label>Pending booking auto-expiry</Label><select value={settings.pending_expiry_minutes ?? 10} onChange={(e) => setSettings({ ...settings, pending_expiry_minutes: Number(e.target.value) })} className="mt-2 h-10 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-sm"><option value={5}>5 minutes</option><option value={10}>10 minutes</option><option value={15}>15 minutes</option><option value={30}>30 minutes</option></select><p className="mt-1 text-[11px] text-zinc-500">Unaccepted booking requests automatically expire after this duration.</p></div><div className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-4 flex items-center justify-between gap-4"><div><Label>Require Google Sign-In to book</Label><p className="mt-1 text-xs text-zinc-500">Stops fake/spam bookings by requiring a verified Gmail before confirming a slot.</p></div><input type="checkbox" checked={settings.require_google_for_booking !== false} onChange={(e) => setSettings({ ...settings, require_google_for_booking: e.target.checked })} className="h-4 w-4 accent-orange-500 shrink-0" /></div><div className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-4"><div className="flex items-center justify-between"><div><Label>Lunch break</Label></div><input type="checkbox" checked={settings.lunch_break.enabled} onChange={(e) => setSettings({ ...settings, lunch_break: { ...settings.lunch_break, enabled: e.target.checked } })} className="h-4 w-4 accent-orange-500" /></div>{settings.lunch_break.enabled && <div className="mt-4 grid gap-4 sm:grid-cols-2"><div><Label>Starts</Label><div className="mt-2"><TimePicker12h value={settings.lunch_break.start_time} onChange={(start_time) => setSettings({ ...settings, lunch_break: { ...settings.lunch_break, start_time } })} /></div></div><div><Label>Ends</Label><div className="mt-2"><TimePicker12h value={settings.lunch_break.end_time} onChange={(end_time) => setSettings({ ...settings, lunch_break: { ...settings.lunch_break, end_time } })} /></div></div></div>}</div><Button onClick={saveHours} className="gap-2"><Save className="h-4 w-4" />Save settings</Button></CardContent></Card>}
    {tab === "services" && <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]"><Card><CardHeader><CardTitle>{editingService ? "Edit service" : "Add a service"}</CardTitle></CardHeader><CardContent className="space-y-4"><div><Label>Name</Label><Input value={serviceDraft.name} onChange={(e) => setServiceDraft({ ...serviceDraft, name: e.target.value })} placeholder="e.g. Beard trim" className="mt-2" /></div><div className="grid grid-cols-2 gap-3"><div><Label>Price</Label><Input type="number" min="0" step="0.01" value={serviceDraft.price} onChange={(e) => setServiceDraft({ ...serviceDraft, price: e.target.value })} placeholder="25.00" className="mt-2" /></div><div><Label>Duration</Label><Input type="number" min="5" step="5" value={serviceDraft.duration_minutes} onChange={(e) => setServiceDraft({ ...serviceDraft, duration_minutes: Number(e.target.value) })} className="mt-2" /></div></div><div><Label>Service picture</Label><div className="mt-2 flex items-center gap-3"><label className="flex h-24 w-32 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed border-zinc-700 bg-zinc-950/60 text-center text-xs text-zinc-500 hover:border-orange-500">{serviceDraft.image_url ? <img src={serviceDraft.image_url} alt="Service preview" className="h-full w-full object-cover" /> : <span><ImagePlus className="mx-auto mb-1 h-5 w-5 text-orange-400" />Upload picture</span>}<input type="file" accept="image/*" className="hidden" onChange={(e) => chooseServiceImage(e.target.files?.[0])} /></label><div className="flex-1"><p className="mb-2 text-[11px] text-zinc-500">Use a clear haircut or beard reference image. JPG, PNG, or WebP.</p><Input value={serviceDraft.image_url ?? ""} onChange={(e) => setServiceDraft({ ...serviceDraft, image_url: e.target.value })} placeholder="Or paste an image URL" /></div></div></div><div><Label>Description</Label><textarea value={serviceDraft.description} onChange={(e) => setServiceDraft({ ...serviceDraft, description: e.target.value })} className="mt-2 min-h-24 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-orange-500" placeholder="What is included?" /></div><div><Label>Category</Label><select value={serviceDraft.category ?? "Hairstyle"} onChange={(e) => setServiceDraft({ ...serviceDraft, category: e.target.value })} className="mt-2 h-10 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-sm"><option value="Hairstyle">Hairstyle</option><option value="Beard">Beard</option><option value="Fades & Tapers">Fades &amp; Tapers</option><option value="Modern & Layered">Modern &amp; Layered</option><option value="Textured & Crops">Textured &amp; Crops</option></select></div><div className="flex gap-2"><Button onClick={saveService} className="gap-2"><Plus className="h-4 w-4" />{editingService ? "Update service" : "Add service"}</Button>{editingService && <Button variant="ghost" onClick={() => { setEditingService(null); setServiceDraft(emptyService()); }}><X className="h-4 w-4" />Cancel</Button>}</div></CardContent></Card><div className="space-y-3">{services.map((item) => <Card key={item.id}><CardContent className="flex items-center justify-between gap-3 p-4"><div className="flex items-center gap-3">{item.image_url ? <img src={item.image_url} alt="" className="h-12 w-12 rounded-lg object-cover" /> : <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-zinc-950 text-zinc-700"><Scissors className="h-4 w-4" /></div>}<div><p className="font-semibold text-white">{item.name}</p><p className="mt-1 text-xs text-zinc-500">{item.category ? `${item.category} · ` : ""}{item.duration_minutes} min · {formatMoney(item.price)}{item.description && ` · ${item.description}`}</p></div></div><div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => { setEditingService(item.id); setServiceDraft({ ...item }); }}><Scissors className="h-3.5 w-3.5" />Edit</Button><Button size="sm" variant="ghost" onClick={async () => { await api.deleteService(item.id); setServices(await api.services()); await queryClient.invalidateQueries({ queryKey: ["services"] }); notifySaved(); }} className="text-rose-300"><Trash2 className="h-3.5 w-3.5" /></Button></div></CardContent></Card>)}</div></div>}
    {tab === "staff" && <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]"><Card><CardHeader><CardTitle>{editingStaff ? "Edit barber" : "Add a barber"}</CardTitle></CardHeader><CardContent className="space-y-4">{!editingStaff && (() => { const me = getAuthUser(); const alreadyLinked = me && staff.some((s) => s.user.id === me.id || s.user.phone_number === me.phone_number || (me.email && s.user.email?.toLowerCase() === me.email.toLowerCase())); if (!me || alreadyLinked) return null; return <Button type="button" variant="outline" size="sm" onClick={() => setStaffDraft({ name: me.name ?? "", phone_number: me.phone_number.startsWith("google-") ? "" : me.phone_number, email: me.email ?? "", bio: "", chair_number: staff.length + 1, color: colors[0] })} className="w-full border-orange-500/40 bg-orange-500/10 text-orange-300 hover:bg-orange-500/20 text-xs">Register myself as a barber</Button>; })()}{staffError && <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{staffError}</div>}<div><Label>Name</Label><Input value={staffDraft.name} onChange={(e) => setStaffDraft({ ...staffDraft, name: e.target.value })} placeholder="Barber name" className="mt-2" /></div><div className="grid grid-cols-2 gap-3"><div><Label>Phone</Label><Input value={staffDraft.phone_number} onChange={(e) => setStaffDraft({ ...staffDraft, phone_number: e.target.value })} className="mt-2" /></div><div><Label>Chair</Label><Input type="number" min="1" value={staffDraft.chair_number} onChange={(e) => setStaffDraft({ ...staffDraft, chair_number: Number(e.target.value) })} className="mt-2" /></div></div><div><Label>Google Email (for Google Sign-In)</Label><Input type="email" value={staffDraft.email} onChange={(e) => setStaffDraft({ ...staffDraft, email: e.target.value })} placeholder="barber@gmail.com" className="mt-2" /></div><div><Label>Chair color</Label><div className="mt-2 flex gap-2">{colors.map((color) => <button type="button" key={color} onClick={() => setStaffDraft({ ...staffDraft, color })} style={{ backgroundColor: color }} className={`h-7 w-7 rounded-full ${staffDraft.color === color ? "ring-2 ring-white ring-offset-2 ring-offset-zinc-900" : "opacity-60"}`} aria-label={`Use ${color}`} />)}</div></div><div><Label>Bio</Label><Input value={staffDraft.bio} onChange={(e) => setStaffDraft({ ...staffDraft, bio: e.target.value })} className="mt-2" /></div><div className="flex gap-2"><Button onClick={saveStaff} className="gap-2"><Save className="h-4 w-4" />{editingStaff ? "Update barber" : "Add barber"}</Button>{editingStaff && <Button variant="ghost" onClick={() => { setEditingStaff(null); setStaffError(null); setStaffDraft({ name: "", phone_number: "", email: "", bio: "", chair_number: staff.length + 1, color: colors[0] }); }}>Cancel</Button>}</div></CardContent></Card><div className="space-y-3">{issuedInvite && <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 flex items-center justify-between gap-2"><span>One-time PIN invite code for <strong>{issuedInvite.name}</strong>: <code className="ml-1 rounded bg-zinc-950 px-2 py-0.5 font-mono text-sm font-bold text-amber-300">{issuedInvite.code}</code> (expires in 10 min)</span><button type="button" onClick={() => setIssuedInvite(null)} className="text-amber-300/70 hover:text-white"><X className="h-3.5 w-3.5" /></button></div>}{staff.map((item) => <Card key={item.id}><CardContent className="flex items-center justify-between gap-3 p-4"><div className="flex items-center gap-3"><span style={{ backgroundColor: item.color }} className="flex h-10 w-10 items-center justify-center rounded-xl text-sm font-black text-zinc-950">{item.chair_number ?? item.user.name.charAt(0)}</span><div><p className="font-semibold text-white">{item.user.name}</p><p className="mt-1 text-xs text-zinc-500">{item.user.phone_number} · {item.user.email ? item.user.email : "No Google email linked"}</p></div></div><div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => { setEditingStaff(item.id); setStaffError(null); setStaffDraft({ name: item.user.name ?? "", phone_number: item.user.phone_number ?? "", email: item.user.email ?? "", bio: item.bio ?? "", chair_number: item.chair_number ?? 1, color: item.color ?? colors[0] }); }}><Palette className="h-3.5 w-3.5" />Edit</Button><Button size="sm" variant="ghost" onClick={async () => { setStaffError(null); try { const res = await api.resetStaffPin(item.id); setIssuedInvite({ name: item.user.name, code: res.invite_code }); } catch (err) { setStaffError(err instanceof Error ? err.message : "Could not reset PIN."); } }} className="text-amber-300">Reset PIN</Button><Button size="sm" variant="ghost" onClick={async () => { setStaffError(null); try { await api.deleteStaff(item.id); setStaff(await api.staff()); await queryClient.invalidateQueries({ queryKey: ["staff"] }); notifySaved(); } catch (err) { setStaffError(err instanceof Error ? err.message : "Could not remove barber."); } }} className="text-rose-300"><Trash2 className="h-3.5 w-3.5" /></Button></div></CardContent></Card>)}</div></div>}
    {tab === "qr" && <Card className="max-w-md mx-auto print:border-0 print:shadow-none"><style>{`@media print { body * { visibility: hidden; } #qr-poster-card, #qr-poster-card * { visibility: visible; } #qr-poster-card { position: fixed; inset: 0; margin: auto; box-shadow: none !important; border: none !important; } }`}</style><CardHeader className="print:hidden"><CardTitle className="flex items-center gap-2 text-lg"><QrCode className="h-5 w-5 text-orange-400" />Front-Desk QR Code</CardTitle></CardHeader><CardContent className="space-y-4"><div className="print:hidden"><Label className="text-xs text-zinc-300 block mb-1.5">Booking Link</Label><Input type="url" value={qrBookingUrl} onChange={(e) => setQrBookingUrl(e.target.value)} placeholder="https://yourbarbershop.vercel.app" className="bg-zinc-950 border-zinc-800 text-zinc-100 text-xs font-mono" /></div><div id="qr-poster-card" className="rounded-2xl bg-white text-zinc-950 p-6 text-center space-y-3 border border-zinc-200 shadow-inner"><div className="text-xl font-black tracking-tight uppercase">BARBER<span className="text-[#FF5722]">SHOP</span></div><p className="text-xs font-semibold text-zinc-600 uppercase tracking-widest">Scan to Book Your Haircut</p><div className="mx-auto w-56 h-56 rounded-xl border border-zinc-200 p-2 bg-white flex items-center justify-center">{qrBookingUrl ? <QRCodeSVG value={qrBookingUrl} size={224} level="M" includeMargin className="w-full h-full" /> : null}</div><p className="text-[11px] font-mono text-zinc-500 break-all">{qrBookingUrl}</p><p className="text-xs text-zinc-600">Pick your style, barber &amp; time slot in 30 seconds.</p></div><div className="flex items-center justify-between gap-2 pt-1 print:hidden"><Button type="button" variant="outline" size="sm" onClick={() => { if (typeof navigator !== "undefined" && qrBookingUrl) { void navigator.clipboard.writeText(qrBookingUrl); setQrCopied(true); setTimeout(() => setQrCopied(false), 2000); } }} className="flex-1 h-9 text-xs border-zinc-700 bg-zinc-950 text-zinc-200 hover:bg-zinc-800 gap-1.5"><Copy className="h-3.5 w-3.5" />{qrCopied ? "Copied!" : "Copy Link"}</Button><Button type="button" size="sm" onClick={() => window.print()} className="flex-1 h-9 text-xs bg-[#FF5722] hover:bg-[#F4511E] text-white font-bold gap-1.5"><Printer className="h-3.5 w-3.5" />Print Poster</Button></div></CardContent></Card>}
  </div></main>;
}
