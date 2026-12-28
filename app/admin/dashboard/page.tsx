"use client";

import { api } from "@/lib/apiClient";
import React, { Suspense, useCallback, useEffect, useState } from "react";
import Typography from "../../components/atoms/Typography";
import Button from "../../components/atoms/Button";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import AdminServiceRequests from "./AdminServiceRequests";
import AdminPrebuiltVendors from "./AdminPrebuiltVendors";
import MetricsCard from "../../components/organisms/MetricsCard";
import {
    getAdminVendors,
    verifyVendor,
    rejectVendor,
    suspendVendor,
    getPendingServices,
    approveService,
    rejectService,
    bulkApproveServices,
    getDashboard,
    getAdminBookings,
    getConversionFunnel,
    getTrafficSources,
    getDeviceBreakdown,
    getZeroResultSearches,
    getSupplyDemandReport,
    getVendorsPerformanceReport,
    getReferralReport,
    getCampaigns,
    getCampaignRoiReport,
    createCampaign,
} from "@/services/adminService";
import { toApiUiError } from "@/utils/apiErrors";

type Tab = "overview" | "vendors" | "prebuilt" | "requests" | "payouts" | "growth" | "campaigns" | "supply_demand" | "referrals";

type Vendor = { id: string; businessName: string; type: string; isVerified: boolean; verificationStatus?: string; createdAt: string };
type PendingService = {
    id: number;
    name: string;
    description: string;
    thumbnail: string | null;
    createdAt: string;
    vendor?: { id: string; businessName: string };
    prices?: { price: number }[];
};
type Dashboard = {
    bookings: { total: number; confirmed: number };
    revenue: { total: number; currency: string };
    vendors: { total: number; verified: number; pendingVerification: number };
    users: { total: number };
    traffic: { todaySessions: number; monthlySessions: number };
};

const ADMIN_TABS: Tab[] = ["overview", "vendors", "prebuilt", "requests", "payouts", "growth", "campaigns", "supply_demand", "referrals"];
const TAB_LABEL: Record<Tab, string> = {
    overview: "Overview",
    vendors: "Vendor & service queue",
    prebuilt: "Pre-built vendors",
    requests: "Service requests",
    payouts: "Payouts & settlements",
    growth: "Growth & funnels",
    campaigns: "Campaigns",
    supply_demand: "Supply vs demand",
    referrals: "Referral programs",
};
const TAB_ICON: Record<Tab, string> = {
    overview: "M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z",
    vendors: "M3 21h18M5 21V7l7-4 7 4v14M9 9h6M9 13h6M9 17h6",
    payouts: "M2 7h20v12H2zM2 11h20M6 15h4",
    prebuilt: "M12 2l3 7h7l-5.5 4 2 7-6.5-4.5L5.5 20l2-7L2 9h7z",
    requests: "M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9",
    growth: "M3 3v18h18M7 15l4-4 4 4 5-6",
    campaigns: "M3 11l18-8v18L3 13zM7 12v6",
    supply_demand: "M4 20V10M10 20V4M16 20v-8M22 20H2",
    referrals: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
};

export default function AdminDashboardPage() {
    // useSearchParams() needs a Suspense boundary for static prerendering.
    return (
        <Suspense fallback={null}>
            <AdminDashboard />
        </Suspense>
    );
}

function AdminDashboard() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const tabParam = searchParams?.get("tab") as Tab | null;
    // The selected section lives in the URL (?tab=vendors) so it survives a
    // reload and can be shared or bookmarked.
    const activeTab: Tab = tabParam && ADMIN_TABS.includes(tabParam) ? tabParam : "overview";
    const setActiveTab = (t: Tab) => {
        router.replace(t === "overview" ? (pathname || "/admin/dashboard") : `${pathname || "/admin/dashboard"}?tab=${t}`, { scroll: false });
        setMenuOpen(false);
    };
    const [menuOpen, setMenuOpen] = useState(false);
    const [vendors, setVendors] = useState<Vendor[]>([]);
    const [dashboard, setDashboard] = useState<Dashboard | null>(null);
    const [adminBookings, setAdminBookings] = useState<any[]>([]);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [approvingId, setApprovingId] = useState<string | null>(null);
    const [pendingServices, setPendingServices] = useState<PendingService[]>([]);
    const [serviceActionId, setServiceActionId] = useState<number | null>(null);
    const [isBulkApproving, setIsBulkApproving] = useState(false);
    const [vendorFilter, setVendorFilter] = useState<"all" | "pending">("pending");

    // Analytics state
    const [funnelData, setFunnelData] = useState<any>(null);
    const [trafficSources, setTrafficSources] = useState<any[]>([]);
    const [deviceData, setDeviceData] = useState<any[]>([]);
    const [zeroResults, setZeroResults] = useState<any[]>([]);
    const [supplyDemand, setSupplyDemand] = useState<any[]>([]);
    const [vendorsPerformance, setVendorsPerformance] = useState<any[]>([]);
    const [referralData, setReferralData] = useState<any[]>([]);
    const [campaigns, setCampaigns] = useState<any[]>([]);
    const [roiReport, setRoiReport] = useState<any[]>([]);

    // Loading states
    const [isLoading, setIsLoading] = useState(true);

    // Modal states
    const [showCampaignModal, setShowCampaignModal] = useState(false);
    const [showBulkConfirmModal, setShowBulkConfirmModal] = useState(false);
    const [newCampaign, setNewCampaign] = useState({
        name: "",
        channel: "google_ads",
        utmCampaign: "",
        budget: "",
        actualSpend: "",
        status: "active",
        targetLocation: "",
        targetRoute: "",
        notes: "",
        startDate: "",
        endDate: "",
    });

    const loadOverview = useCallback(async () => {
        try {
            const [vendorResult, dashboardResult, pendingServicesResult, bookingsResult] = await Promise.all([
                getAdminVendors(1, 100),
                getDashboard(),
                getPendingServices(),
                getAdminBookings(undefined, 1, 50),
            ]);
            setVendors(Array.isArray(vendorResult?.data) ? vendorResult.data : []);
            setDashboard(dashboardResult?.data || dashboardResult);
            setPendingServices(Array.isArray(pendingServicesResult) ? pendingServicesResult : []);
            // /admin/bookings is paged: { data: { data: [...], total, ... } } (or already unwrapped).
            const bk: any = bookingsResult;
            const rows = [bk?.data?.data, bk?.data, bk].find((x) => Array.isArray(x));
            setAdminBookings(rows ?? []);
        } catch (err) {
            setErrorMessage(toApiUiError(err, "We could not load the dashboard.").message);
        }
    }, []);

    const loadAnalytics = useCallback(async () => {
        try {
            const [
                funnelRes,
                trafficRes,
                deviceRes,
                zeroRes,
                supplyRes,
                performanceRes,
                refRes,
                roiRes,
            ] = await Promise.all([
                getConversionFunnel(),
                getTrafficSources(),
                getDeviceBreakdown(),
                getZeroResultSearches(10),
                getSupplyDemandReport(),
                getVendorsPerformanceReport(),
                getReferralReport(),
                getCampaignRoiReport(),
            ]);

            setFunnelData(funnelRes?.data || funnelRes);
            setTrafficSources(trafficRes?.data || trafficRes || []);
            setDeviceData(deviceRes?.data || deviceRes || []);
            setZeroResults(zeroRes?.data || zeroRes || []);
            setSupplyDemand(supplyRes?.data || supplyRes || []);
            setVendorsPerformance(performanceRes?.data || performanceRes || []);
            setReferralData(refRes?.data || refRes || []);
            setRoiReport(roiRes?.data || roiRes || []);
        } catch (err) {
            console.error("Failed to load growth analytics", err);
        }
    }, []);

    // The spinner waits only for the overview (vendors, services, bookings).
    // It used to also wait for eight analytics aggregates; any slow one kept
    // the whole admin on "Loading admin dashboard…" (intermittent hang seen
    // at 360px after a reload). Analytics now fills in when it arrives.
    const initData = useCallback(async () => {
        setIsLoading(true);
        try {
            await loadOverview();
        } finally {
            setIsLoading(false);
        }
        void loadAnalytics();
    }, [loadOverview, loadAnalytics]);

    useEffect(() => {
        initData();
    }, [initData]);

    const handleApprove = async (vendorId: string) => {
        setApprovingId(vendorId);
        try {
            await verifyVendor(vendorId);
            setVendors((prev) => prev.map((v) => (v.id === vendorId ? { ...v, isVerified: true } : v)));
            if (dashboard) {
                setDashboard({
                    ...dashboard,
                    vendors: {
                        ...dashboard.vendors,
                        verified: dashboard.vendors.verified + 1,
                        pendingVerification: Math.max(0, dashboard.vendors.pendingVerification - 1),
                    },
                });
            }
        } catch (err) {
            setErrorMessage(toApiUiError(err, "We could not approve this vendor.").message);
        } finally {
            setApprovingId(null);
        }
    };

    const handleReject = async (vendorId: string, businessName: string) => {
        if (!window.confirm(`Reject "${businessName}"? This vendor will stay unverified and won't appear anywhere public-facing.`)) return;
        setApprovingId(vendorId);
        try {
            await rejectVendor(vendorId);
            setVendors((prev) => prev.map((v) => (v.id === vendorId ? { ...v, isVerified: false } : v)));
            if (dashboard) {
                setDashboard({
                    ...dashboard,
                    vendors: {
                        ...dashboard.vendors,
                        pendingVerification: Math.max(0, dashboard.vendors.pendingVerification - 1),
                    },
                });
            }
        } catch (err) {
            setErrorMessage(toApiUiError(err, "We could not reject this vendor.").message);
        } finally {
            setApprovingId(null);
        }
    };

    const handleSuspend = async (vendorId: string, businessName: string) => {
        if (!window.confirm(`Revoke verification for "${businessName}"? They will immediately stop appearing anywhere public-facing (e.g. the homepage), without deleting their record.`)) return;
        setApprovingId(vendorId);
        try {
            await suspendVendor(vendorId);
            setVendors((prev) => prev.map((v) => (v.id === vendorId ? { ...v, isVerified: false } : v)));
            if (dashboard) {
                setDashboard({
                    ...dashboard,
                    vendors: { ...dashboard.vendors, verified: Math.max(0, dashboard.vendors.verified - 1) },
                });
            }
        } catch (err) {
            setErrorMessage(toApiUiError(err, "We could not revoke this vendor's verification.").message);
        } finally {
            setApprovingId(null);
        }
    };

    const handleApproveService = async (serviceId: number) => {
        setServiceActionId(serviceId);
        try {
            await approveService(serviceId);
            setPendingServices((prev) => prev.filter((s) => s.id !== serviceId));
        } catch (err) {
            setErrorMessage(toApiUiError(err, "We could not approve this service.").message);
        } finally {
            setServiceActionId(null);
        }
    };

    const handleRejectService = async (serviceId: number) => {
        setServiceActionId(serviceId);
        try {
            await rejectService(serviceId);
            setPendingServices((prev) => prev.filter((s) => s.id !== serviceId));
        } catch (err) {
            setErrorMessage(toApiUiError(err, "We could not reject this service.").message);
        } finally {
            setServiceActionId(null);
        }
    };

    const handleBulkApproveServices = async () => {
        setIsBulkApproving(true);
        try {
            await bulkApproveServices();
            setPendingServices([]);
            setShowBulkConfirmModal(false);
            const dash = await getDashboard();
            setDashboard(dash?.data || dash);
        } catch (err) {
            setErrorMessage(toApiUiError(err, "We could not bulk approve services.").message);
        } finally {
            setIsBulkApproving(false);
        }
    };

    const handleCreateCampaign = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const payload = {
                ...newCampaign,
                budget: newCampaign.budget ? parseFloat(newCampaign.budget) : undefined,
                actualSpend: newCampaign.actualSpend ? parseFloat(newCampaign.actualSpend) : undefined,
                startDate: newCampaign.startDate ? new Date(newCampaign.startDate) : undefined,
                endDate: newCampaign.endDate ? new Date(newCampaign.endDate) : undefined,
            };
            await createCampaign(payload);
            setShowCampaignModal(false);
            setNewCampaign({
                name: "",
                channel: "google_ads",
                utmCampaign: "",
                budget: "",
                actualSpend: "",
                status: "active",
                targetLocation: "",
                targetRoute: "",
                notes: "",
                startDate: "",
                endDate: "",
            });
            const roiRes = await getCampaignRoiReport();
            setRoiReport(roiRes?.data || roiRes || []);
        } catch (err) {
            setErrorMessage(toApiUiError(err, "Failed to create campaign").message);
        }
    };

    const [notifPanel, setNotifPanel] = useState<{ bookingId: number; items: any[] | null } | null>(null);
    const openBookingNotifications = async (bookingId: number) => {
        setNotifPanel({ bookingId, items: null });
        try {
            const raw: any = await api.get(`/notifications/admin/all?bookingId=${bookingId}`, { skipCache: true });
            const list = raw?.data ?? raw;
            setNotifPanel({ bookingId, items: Array.isArray(list) ? list : [] });
        } catch (err) {
            setNotifPanel({ bookingId, items: [] });
            setErrorMessage(toApiUiError(err, "Could not load notifications.").message);
        }
    };

    // Awaiting a decision only: rejected and suspended vendors are not "pending".
    const pendingVendorsList = vendors.filter((v) =>
        !v.isVerified && (!v.verificationStatus || v.verificationStatus === "UNVERIFIED" || v.verificationStatus === "PENDING"));
    const displayedVendors = vendorFilter === "pending" ? pendingVendorsList : vendors;

    if (isLoading) {
        return (
            <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-600 mx-auto mb-4" />
                    <Typography variant="p" className="text-slate-600">Loading admin dashboard…</Typography>
                </div>
            </div>
        );
    }

    // Vendors awaiting verification (that is what the Vendor tab lists);
    // pending services are listed on Overview, which gets their count.
    const tabBadge = (t: Tab) => (t === "vendors" ? (dashboard?.vendors.pendingVerification ?? 0) : t === "overview" ? pendingServices.length : 0);
    const NavList = ({ testId }: { testId: string }) => (
        <ul className="space-y-1" data-testid={testId}>
            {ADMIN_TABS.map((t) => {
                const active = activeTab === t;
                const badge = tabBadge(t);
                return (
                    <li key={t}>
                        <button
                            type="button"
                            onClick={() => setActiveTab(t)}
                            aria-current={active ? "page" : undefined}
                            className={`w-full min-h-[44px] flex items-center gap-3 px-3 rounded-xl text-sm font-semibold text-left transition-colors ${
                                active ? "bg-emerald-700 text-white shadow-sm" : "text-slate-700 hover:bg-slate-100"
                            }`}
                        >
                            <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TAB_ICON[t]} /></svg>
                            <span className="flex-1">{TAB_LABEL[t]}</span>
                            {badge > 0 && (
                                <span className={`min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center ${active ? "bg-white text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{badge}</span>
                            )}
                        </button>
                    </li>
                );
            })}
        </ul>
    );

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900 pb-32">
            <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8">
                {/* Desktop sidebar menu */}
                <aside className="hidden lg:block" aria-label="Admin menu">
                    <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                        <p className="px-3 pt-1 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">Admin</p>
                        <NavList testId="admin-sidebar" />
                    </div>
                </aside>

                <div className="min-w-0">
                <header className="mb-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <p className="text-xs font-semibold text-emerald-700">Admin dashboard</p>
                        <Typography variant="h1" className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight">
                            {TAB_LABEL[activeTab]}
                        </Typography>
                    </div>
                    <div className="flex gap-2">
                        <Button
                            onClick={() => setShowCampaignModal(true)}
                            className="bg-emerald-700 hover:bg-emerald-800 text-white font-semibold py-2.5 px-5 rounded-xl text-sm shadow-sm"
                        >
                            + Create campaign
                        </Button>
                    </div>
                </header>

                {errorMessage && (
                    <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-2xl p-4 mb-6">{errorMessage}</p>
                )}

                {/* Mobile menu: one button that lists every section (the old
                    horizontal strip hid most sections off-screen). */}
                <div className="lg:hidden mb-6 relative">
                    <button
                        type="button"
                        onClick={() => setMenuOpen((v) => !v)}
                        aria-expanded={menuOpen}
                        aria-controls="admin-mobile-menu"
                        data-testid="admin-menu-button"
                        className="w-full min-h-[48px] flex items-center justify-between gap-3 px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900 shadow-sm"
                    >
                        <span className="flex items-center gap-2">
                            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
                            Menu · {TAB_LABEL[activeTab]}
                        </span>
                        <svg viewBox="0 0 24 24" className={`w-4 h-4 transition-transform ${menuOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                    </button>
                    {menuOpen && (
                        <div id="admin-mobile-menu" className="absolute z-30 left-0 right-0 mt-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                            <NavList testId="admin-mobile-nav" />
                        </div>
                    )}
                </div>

                {/* Tab Content */}
                {activeTab === "requests" && <AdminServiceRequests />}
                {activeTab === "prebuilt" && <AdminPrebuiltVendors />}
                {activeTab === "overview" && (
                    <div className="space-y-8">
                        {/* High Priority Metric Cards */}
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                            <MetricsCard
                                label="Total Revenue"
                                value={dashboard ? `₹${dashboard.revenue.total.toLocaleString()}` : "₹0"}
                                icon={<span className="text-2xl">💰</span>}
                            />
                            <MetricsCard
                                label="Total Platform Users"
                                value={dashboard ? dashboard.users.total : "0"}
                                icon={<span className="text-2xl">👥</span>}
                            />
                            <MetricsCard
                                label="Pending Vendor Verifications"
                                value={dashboard ? dashboard.vendors.pendingVerification : 0}
                                icon={<span className="text-2xl">⚡</span>}
                            />
                            <MetricsCard
                                label="Pending Service Approvals"
                                value={pendingServices.length}
                                icon={<span className="text-2xl">⏳</span>}
                            />
                        </div>

                        {/* Pending Service Approvals Queue */}
                        <section className="bg-white border border-slate-200 rounded-3xl p-6">
                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                                <div>
                                    <Typography variant="h3" className="text-base font-black text-emerald-700 uppercase tracking-widest">
                                        Pending Service Approvals ({pendingServices.length})
                                    </Typography>
                                    <p className="text-xs text-slate-600 mt-0.5">Services awaiting moderation to appear in public traveler search</p>
                                </div>
                                {pendingServices.length > 0 && (
                                    <Button
                                        type="button"
                                        onClick={() => setShowBulkConfirmModal(true)}
                                        disabled={isBulkApproving}
                                        className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 px-4 rounded-xl text-xs disabled:opacity-50 transition-all flex items-center gap-1.5 shadow-md shadow-emerald-700/10"
                                    >
                                        <span>⚡</span>
                                        {isBulkApproving ? "Approving All..." : `Bulk Approve All (${pendingServices.length})`}
                                    </Button>
                                )}
                            </div>

                            {pendingServices.length === 0 ? (
                                <div className="text-center py-12 border border-dashed border-slate-200 rounded-2xl">
                                    <p className="text-sm text-slate-500 font-medium">All services have been reviewed and approved!</p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs border-collapse">
                                        <thead>
                                            <tr className="border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                                                <th className="px-4 pb-3">Vendor</th>
                                                <th className="px-4 pb-3">Service Name</th>
                                                <th className="px-4 pb-3">Description</th>
                                                <th className="px-4 pb-3">Base Price</th>
                                                <th className="px-4 pb-3">Preview</th>
                                                <th className="px-4 pb-3 text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {pendingServices.map((service) => (
                                                <tr key={service.id} className="border-b border-slate-200 text-slate-700 align-middle">
                                                    <td className="px-4 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                                                        {service.vendor?.businessName || "—"}
                                                    </td>
                                                    <td className="px-4 py-3.5 font-semibold text-emerald-800 whitespace-nowrap">
                                                        {service.name}
                                                    </td>
                                                    <td className="px-4 py-3.5 text-slate-600 max-w-xs truncate">
                                                        {service.description || "No description"}
                                                    </td>
                                                    <td className="px-4 py-3.5 font-bold text-emerald-700 whitespace-nowrap">
                                                        {service.prices?.[0]?.price != null ? `₹${service.prices[0].price}` : "—"}
                                                    </td>
                                                    <td className="px-4 py-3.5">
                                                        {service.thumbnail ? (
                                                            // eslint-disable-next-line @next/next/no-img-element
                                                            <img src={service.thumbnail} alt={service.name} className="w-14 h-10 object-cover rounded-lg border border-slate-200" />
                                                        ) : (
                                                            <span className="text-[10px] bg-slate-50 px-2 py-1 rounded text-slate-500 font-mono">NO IMAGE</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                                        <div className="flex gap-2 justify-end">
                                                            <Button
                                                                onClick={() => handleApproveService(service.id)}
                                                                disabled={serviceActionId === service.id}
                                                                className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
                                                            >
                                                                {serviceActionId === service.id ? "…" : "Approve"}
                                                            </Button>
                                                            <Button
                                                                onClick={() => handleRejectService(service.id)}
                                                                disabled={serviceActionId === service.id}
                                                                className="h-8 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold disabled:opacity-50"
                                                            >
                                                                {serviceActionId === service.id ? "…" : "Reject"}
                                                            </Button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </section>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                            {/* Pending Vendors Summary */}
                            <section className="bg-white border border-slate-200 rounded-3xl p-6">
                                <div className="flex justify-between items-center mb-4">
                                    <Typography variant="h3" className="text-base font-black text-emerald-700 uppercase tracking-widest">
                                        Pending Vendor Verifications ({pendingVendorsList.length})
                                    </Typography>
                                    <button onClick={() => setActiveTab("vendors")} className="text-xs font-bold text-emerald-700 hover:underline">View All →</button>
                                </div>
                                {pendingVendorsList.length === 0 ? (
                                    <div className="text-center py-12 border border-dashed border-slate-200 rounded-2xl">
                                        <p className="text-sm text-slate-500 font-medium">No pending vendor applications.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
                                        {pendingVendorsList.slice(0, 5).map((vendor) => (
                                            <div key={vendor.id} className="bg-slate-50 border border-slate-200 p-4 rounded-2xl flex justify-between items-center">
                                                <div>
                                                    <h4 className="font-bold text-slate-800 text-sm">{vendor.businessName}</h4>
                                                    <p className="text-[10px] font-bold text-emerald-700 uppercase tracking-wide mt-0.5">
                                                        Applied {new Date(vendor.createdAt).toLocaleDateString()}
                                                    </p>
                                                </div>
                                                <div className="flex gap-1.5 shrink-0">
                                                    <Button
                                                        onClick={() => handleApprove(vendor.id)}
                                                        disabled={approvingId === vendor.id}
                                                        className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
                                                    >
                                                        {approvingId === vendor.id ? "…" : "Verify"}
                                                    </Button>
                                                    <Button
                                                        onClick={() => handleReject(vendor.id, vendor.businessName)}
                                                        disabled={approvingId === vendor.id}
                                                        className="h-8 px-3 rounded-lg bg-slate-100 hover:bg-rose-50 text-rose-700 text-xs font-bold disabled:opacity-50 border border-slate-300"
                                                    >
                                                        Reject
                                                    </Button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </section>

                            {/* Supply Gap Searches */}
                            <section className="bg-white border border-slate-200 rounded-3xl p-6">
                                <Typography variant="h3" className="text-base font-black text-emerald-700 uppercase tracking-widest mb-4">
                                    Top Zero-Result Search Queries (Supply Gaps)
                                </Typography>
                                {zeroResults.length === 0 ? (
                                    <div className="text-center py-12 border border-dashed border-slate-200 rounded-2xl">
                                        <p className="text-sm text-slate-500 font-medium">No zero-result searches logged.</p>
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-xs border-collapse">
                                            <thead>
                                                <tr className="border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                                                    <th className="px-3 pb-3">Keyword</th>
                                                    <th className="px-3 pb-3">Destination</th>
                                                    <th className="px-3 pb-3 text-right">Hits</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {zeroResults.map((item, idx) => (
                                                    <tr key={idx} className="border-b border-slate-200 text-slate-700">
                                                        <td className="px-3 py-3 font-semibold text-slate-900">{item.query}</td>
                                                        <td className="px-3 py-3 text-slate-600">{item.location || "Any"}</td>
                                                        <td className="px-3 py-3 text-right font-black text-amber-700">{item.count}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </section>
                        </div>
                    </div>
                )}

                {/* Vendor Verification Queue Tab */}
                {activeTab === "vendors" && (
                    <div className="space-y-6">
                        <div className="bg-white border border-slate-200 rounded-3xl p-6">
                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                                <div>
                                    <Typography variant="h3" className="text-base font-black text-emerald-700 uppercase tracking-widest">
                                        Vendor Operations &amp; Verification Queue
                                    </Typography>
                                    <p className="text-xs text-slate-600 mt-0.5">Manage partner verification statuses across Pahari Yatri network</p>
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => setVendorFilter("pending")}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold ${vendorFilter === "pending" ? "bg-emerald-700 text-white" : "bg-slate-100 text-slate-600"}`}
                                    >
                                        Pending Verification ({pendingVendorsList.length})
                                    </button>
                                    <button
                                        onClick={() => setVendorFilter("all")}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold ${vendorFilter === "all" ? "bg-emerald-700 text-white" : "bg-slate-100 text-slate-600"}`}
                                    >
                                        All Vendors ({vendors.length})
                                    </button>
                                </div>
                            </div>

                            {displayedVendors.length === 0 ? (
                                <div className="text-center py-12 border border-dashed border-slate-200 rounded-2xl">
                                    <p className="text-sm text-slate-500 font-medium">No vendors found for this filter.</p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs border-collapse">
                                        <thead>
                                            <tr className="border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                                                <th className="px-4 pb-3">Business Name</th>
                                                <th className="px-4 pb-3">Category / Type</th>
                                                <th className="px-4 pb-3">Registered Date</th>
                                                <th className="px-4 pb-3">Verification Status</th>
                                                <th className="px-4 pb-3 text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {displayedVendors.map((vendor) => (
                                                <tr key={vendor.id} className="border-b border-slate-200 text-slate-700 align-middle">
                                                    <td className="px-4 py-3.5 font-bold text-slate-900 whitespace-nowrap">
                                                        {vendor.businessName}
                                                    </td>
                                                    <td className="px-4 py-3.5 text-slate-600 uppercase tracking-wider text-[10px]">
                                                        {vendor.type || "Local Partner"}
                                                    </td>
                                                    <td className="px-4 py-3.5 text-slate-600">
                                                        {new Date(vendor.createdAt).toLocaleDateString()}
                                                    </td>
                                                    <td className="px-4 py-3.5">
                                                        {vendor.isVerified ? (
                                                            <span className="px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                Verified
                                                            </span>
                                                        ) : (
                                                            <span className="px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase bg-amber-50 text-amber-700 border border-amber-200">
                                                                Unverified
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                                        <div className="flex gap-1.5 justify-end">
                                                            {!vendor.isVerified ? (
                                                                <>
                                                                    <Button
                                                                        onClick={() => handleApprove(vendor.id)}
                                                                        disabled={approvingId === vendor.id}
                                                                        className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
                                                                    >
                                                                        {approvingId === vendor.id ? "…" : "Verify Vendor"}
                                                                    </Button>
                                                                    <Button
                                                                        onClick={() => handleReject(vendor.id, vendor.businessName)}
                                                                        disabled={approvingId === vendor.id}
                                                                        className="h-8 px-3 rounded-lg bg-slate-100 hover:bg-rose-50 text-rose-700 text-xs font-bold disabled:opacity-50 border border-slate-300"
                                                                    >
                                                                        Reject
                                                                    </Button>
                                                                </>
                                                            ) : (
                                                                <Button
                                                                    onClick={() => handleSuspend(vendor.id, vendor.businessName)}
                                                                    disabled={approvingId === vendor.id}
                                                                    className="h-8 px-3 rounded-lg bg-slate-100 hover:bg-rose-50 text-rose-700 text-xs font-bold disabled:opacity-50 border border-slate-300"
                                                                >
                                                                    {approvingId === vendor.id ? "…" : "Revoke Verification"}
                                                                </Button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Financial Disbursement / Payout Queue Tab */}
                {activeTab === "payouts" && (
                    <div className="space-y-6">
                        <div className="bg-white border border-slate-200 rounded-3xl p-6">
                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                                <div>
                                    <Typography variant="h3" className="text-base font-black text-emerald-700 uppercase tracking-widest">
                                        Financial Disbursements &amp; Settlements Queue
                                    </Typography>
                                    <p className="text-xs text-slate-600 mt-0.5">Booking totals, reservation fees, payment and refund status</p>
                                </div>
                            </div>

                            {adminBookings.length === 0 ? (
                                <div className="text-center py-12 border border-dashed border-slate-200 rounded-2xl">
                                    <p className="text-sm text-slate-500 font-medium">No financial transactions recorded yet.</p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs border-collapse">
                                        <thead>
                                            <tr className="border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                                                <th className="px-4 pb-3">Booking ID</th>
                                                <th className="px-4 pb-3">Date</th>
                                                <th className="px-4 pb-3">Traveler</th>
                                                <th className="px-4 pb-3 text-right">Booking total</th>
                                                <th className="px-4 pb-3 text-right">Reservation fee</th>
                                                <th className="px-4 pb-3">Payment</th>
                                                <th className="px-4 pb-3">Booking Status</th>
                                                <th className="px-4 pb-3">Notifications</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {adminBookings.map((b) => {
                                                // Real values only: no assumed commission %, no
                                                // placeholder amount, no invented "settled" state.
                                                const totalAmount = b.totalAmount != null ? Number(b.totalAmount) : null;
                                                const fee = b.reservationFeeAmount != null ? Number(b.reservationFeeAmount) : null;
                                                const payments: any[] = Array.isArray(b.payments) ? [...b.payments] : [];
                                                payments.sort((x, y) => new Date(y.updatedAt || y.createdAt).getTime() - new Date(x.updatedAt || x.createdAt).getTime());
                                                const payStatus = payments[0]?.status || "NONE";
                                                const phone: string = b.user?.phone || "";
                                                const traveler = [b.user?.firstName, b.user?.lastName].filter(Boolean).join(" ") || (phone ? `+91******${phone.replace(/\D/g, "").slice(-4)}` : "Traveler");
                                                return (
                                                    <tr key={b.id} className="border-b border-slate-200 text-slate-700 align-middle">
                                                        <td className="px-4 py-3.5 font-bold text-slate-900">#{b.id}</td>
                                                        <td className="px-4 py-3.5 text-slate-600">{new Date(b.createdAt).toLocaleDateString()}</td>
                                                        <td className="px-4 py-3.5 text-slate-700">{traveler}</td>
                                                        <td className="px-4 py-3.5 text-right font-bold text-slate-900">{totalAmount != null ? `₹${totalAmount.toLocaleString("en-IN")}` : "—"}</td>
                                                        <td className="px-4 py-3.5 text-right text-emerald-700 font-bold">{fee != null ? `₹${fee.toLocaleString("en-IN")}` : "—"}</td>
                                                        <td className="px-4 py-3.5">
                                                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-slate-100 text-slate-700" data-testid="admin-payment-status">{payStatus}</span>
                                                        </td>
                                                        <td className="px-4 py-3.5">
                                                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                                                                b.status === "CONFIRMED" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-slate-100 text-slate-600"
                                                            }`}>
                                                                {b.status}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => openBookingNotifications(b.id)}
                                                                className="min-h-[36px] px-3 rounded-lg border border-slate-300 text-[10px] font-bold uppercase text-slate-700 hover:bg-slate-100"
                                                            >
                                                                View
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                            {notifPanel && (
                                <div className="mt-6 p-4 rounded-2xl border border-slate-200 bg-slate-50" data-testid="admin-notifications-panel">
                                    <div className="flex items-center justify-between mb-3">
                                        <p className="text-sm font-bold text-slate-900">Notifications · Booking #{notifPanel.bookingId}</p>
                                        <button type="button" onClick={() => setNotifPanel(null)} className="text-xs text-slate-600 min-h-[36px] px-2">Close</button>
                                    </div>
                                    {notifPanel.items === null ? (
                                        <p className="text-xs text-slate-500">Loading…</p>
                                    ) : notifPanel.items.length === 0 ? (
                                        <p className="text-xs text-slate-500">No notifications recorded for this booking.</p>
                                    ) : (
                                        <ul className="space-y-2">
                                            {notifPanel.items.map((n: any) => (
                                                <li key={n.id} className="text-xs text-slate-700">
                                                    <span className="font-bold text-slate-900">{n.kind}</span> → {n.recipientVendorId ? "vendor" : "traveler"} · {new Date(n.createdAt).toLocaleString("en-IN")} · {n.readAt ? "read" : "unread"} · external: {n.externalStatus}
                                                    <div className="text-slate-500">{n.title}</div>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            )}

                        </div>
                    </div>
                )}

                {activeTab === "growth" && (
                    <div className="space-y-8">
                        {/* Funnel Metrics */}
                        <div className="bg-white border border-slate-200 rounded-3xl p-6">
                            <Typography variant="h3" className="text-base font-black text-emerald-700 uppercase tracking-widest mb-6">
                                Standard Visitor Conversion Funnel
                            </Typography>
                            {funnelData ? (
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                                    <div className="bg-slate-50 border border-slate-200 p-5 rounded-2xl relative overflow-hidden">
                                        <div className="absolute top-0 left-0 w-2 h-full bg-blue-500" />
                                        <p className="text-slate-600 text-[10px] font-black uppercase tracking-wider">Step 1: Session Started</p>
                                        <p className="text-2xl font-black mt-2 text-slate-900">{funnelData.totalSessions}</p>
                                        <p className="text-slate-500 text-[10px] mt-1">100% of traffic</p>
                                    </div>
                                    <div className="bg-slate-50 border border-slate-200 p-5 rounded-2xl relative overflow-hidden">
                                        <div className="absolute top-0 left-0 w-2 h-full bg-emerald-600" />
                                        <p className="text-slate-600 text-[10px] font-black uppercase tracking-wider">Step 2: Planner Used</p>
                                        <p className="text-2xl font-black mt-2 text-slate-900">{funnelData.plannerStarted}</p>
                                        <p className="text-emerald-700 text-[10px] mt-1 font-bold">
                                            {funnelData.totalSessions > 0
                                                ? (Math.min(100, (funnelData.plannerStarted / funnelData.totalSessions) * 100)).toFixed(1) + "%"
                                                : "0%"} conversion
                                        </p>
                                    </div>
                                    <div className="bg-slate-50 border border-slate-200 p-5 rounded-2xl relative overflow-hidden">
                                        <div className="absolute top-0 left-0 w-2 h-full bg-amber-500" />
                                        <p className="text-slate-600 text-[10px] font-black uppercase tracking-wider">Step 3: Booking Initiated</p>
                                        <p className="text-2xl font-black mt-2 text-slate-900">{funnelData.bookingsStarted}</p>
                                        <p className="text-amber-700 text-[10px] mt-1 font-bold">
                                            {funnelData.plannerStarted > 0
                                                ? (Math.min(100, (funnelData.bookingsStarted / funnelData.plannerStarted) * 100)).toFixed(1) + "%"
                                                : "0%"} conversion
                                        </p>
                                    </div>
                                    <div className="bg-slate-50 border border-slate-200 p-5 rounded-2xl relative overflow-hidden">
                                        <div className="absolute top-0 left-0 w-2 h-full bg-emerald-500" />
                                        <p className="text-slate-600 text-[10px] font-black uppercase tracking-wider">Step 4: Booking Completed</p>
                                        <p className="text-2xl font-black mt-2 text-slate-900">{funnelData.paymentsCompleted}</p>
                                        <p className="text-emerald-700 text-[10px] mt-1 font-bold">
                                            {funnelData.totalSessions > 0
                                                ? (Math.min(100, (funnelData.paymentsCompleted / funnelData.totalSessions) * 100)).toFixed(1) + "%"
                                                : "0%"} overall conversion
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <div className="text-center py-6">No funnel analytics loaded.</div>
                            )}
                        </div>

                        {/* Traffic Sources & Platforms */}
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-3xl p-6">
                                <Typography variant="h3" className="text-base font-black text-emerald-700 uppercase tracking-widest mb-4">
                                    UTM Attribution (Traffic Sources)
                                </Typography>
                                {trafficSources.length === 0 ? (
                                    <p className="text-xs text-slate-500 py-6">No campaign UTM traffic detected yet.</p>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-xs border-collapse">
                                            <thead>
                                                <tr className="border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                                                    <th className="px-3 pb-3">Source</th>
                                                    <th className="px-3 pb-3">Medium</th>
                                                    <th className="px-3 pb-3">Campaign</th>
                                                    <th className="px-3 pb-3 text-right">Sessions</th>
                                                    <th className="px-3 pb-3 text-right">Conversions</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {trafficSources.map((item, idx) => (
                                                    <tr key={idx} className="border-b border-slate-200 text-slate-700">
                                                        <td className="px-3 py-3 font-semibold text-slate-800">{item.source || "direct"}</td>
                                                        <td className="px-3 py-3 text-slate-600">{item.medium || "none"}</td>
                                                        <td className="px-3 py-3 text-emerald-700">{item.campaign || "organic"}</td>
                                                        <td className="px-3 py-3 text-right font-bold text-slate-900">{item.sessions}</td>
                                                        <td className="px-3 py-3 text-right font-bold text-emerald-700">{item.conversions}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>

                            <div className="bg-white border border-slate-200 rounded-3xl p-6">
                                <Typography variant="h3" className="text-base font-black text-emerald-700 uppercase tracking-widest mb-6">
                                    Platforms &amp; Devices
                                </Typography>
                                {deviceData.length === 0 ? (
                                    <p className="text-xs text-slate-500 py-6">No device traffic detected.</p>
                                ) : (
                                    <div className="space-y-6">
                                        {deviceData.map((item, idx) => (
                                            <div key={idx} className="space-y-2">
                                                <div className="flex justify-between text-xs font-bold uppercase tracking-wider text-slate-700">
                                                    <span>{item.platform || "Desktop"}</span>
                                                    <span>{item.sessions} sessions ({item.conversions} conv)</span>
                                                </div>
                                                <div className="w-full bg-slate-50 h-3 rounded-full overflow-hidden border border-slate-200">
                                                    <div
                                                        className="bg-emerald-600 h-full rounded-full"
                                                        style={{ width: `${Math.min(100, (item.sessions / Math.max(1, deviceData.reduce((acc, curr) => acc + Number(curr.sessions), 0))) * 100)}%` }}
                                                    />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === "campaigns" && (
                    <div className="space-y-8">
                        <div className="bg-white border border-slate-200 rounded-3xl p-6">
                            <Typography variant="h3" className="text-base font-black text-emerald-700 uppercase tracking-widest mb-6">
                                Marketing Campaign Performance &amp; ROI
                            </Typography>
                            {roiReport.length === 0 ? (
                                <div className="text-center py-12 border border-dashed border-slate-200 rounded-2xl">
                                    <p className="text-sm text-slate-500 font-medium mb-4">No active marketing campaigns.</p>
                                    <Button onClick={() => setShowCampaignModal(true)} className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold py-2 px-4 rounded-xl text-xs">
                                        Create First Campaign
                                    </Button>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs border-collapse">
                                        <thead>
                                            <tr className="border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                                                <th className="px-4 pb-3">Name</th>
                                                <th className="px-4 pb-3">Channel</th>
                                                <th className="px-4 pb-3 text-right">Budget</th>
                                                <th className="px-4 pb-3 text-right">Spend</th>
                                                <th className="px-4 pb-3 text-right">Sessions</th>
                                                <th className="px-4 pb-3 text-right">Conversions</th>
                                                <th className="px-4 pb-3 text-right">Revenue</th>
                                                <th className="px-4 pb-3 text-right">CPC / CPA</th>
                                                <th className="px-4 pb-3 text-right">ROI</th>
                                                <th className="px-4 pb-3">Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {roiReport.map((campaign, idx) => (
                                                <tr key={idx} className="border-b border-slate-200 text-slate-700">
                                                    <td className="px-4 py-3 font-semibold text-slate-900">{campaign.name}</td>
                                                    <td className="px-4 py-3 text-slate-600 uppercase tracking-wider text-[10px]">{campaign.channel}</td>
                                                    <td className="px-4 py-3 text-right font-bold text-slate-700">₹{campaign.budget}</td>
                                                    <td className="px-4 py-3 text-right font-bold text-slate-700">₹{campaign.spend}</td>
                                                    <td className="px-4 py-3 text-right font-bold text-slate-900">{campaign.sessions}</td>
                                                    <td className="px-4 py-3 text-right font-bold text-slate-900">{campaign.conversions}</td>
                                                    <td className="px-4 py-3 text-right font-bold text-emerald-700">₹{campaign.revenue.toLocaleString()}</td>
                                                    <td className="px-4 py-3 text-right text-slate-600">
                                                        ₹{campaign.cpc} / <span className="text-amber-700">₹{campaign.cpa}</span>
                                                    </td>
                                                    <td className="px-4 py-3 text-right font-black text-emerald-700">{campaign.roi}</td>
                                                    <td className="px-4 py-3">
                                                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                                                            campaign.status === "active" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-slate-100 text-slate-600"
                                                        }`}>
                                                            {campaign.status}
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {activeTab === "supply_demand" && (
                    <div className="space-y-8">
                        <div className="bg-white border border-slate-200 rounded-3xl p-6">
                            <Typography variant="h3" className="text-base font-black text-emerald-700 uppercase tracking-widest mb-6">
                                Supply vs Demand Performance by Location
                            </Typography>
                            {supplyDemand.length === 0 ? (
                                <p className="text-xs text-slate-500 py-6">No location data generated.</p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs border-collapse">
                                        <thead>
                                            <tr className="border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                                                <th className="px-4 pb-3">Location / Region</th>
                                                <th className="px-4 pb-3 text-right">Searches (Demand)</th>
                                                <th className="px-4 pb-3 text-right">Trip Builds</th>
                                                <th className="px-4 pb-3 text-right">Bookings</th>
                                                <th className="px-4 pb-3 text-right">Active Vendors</th>
                                                <th className="px-4 pb-3 text-right">Active Services (Supply)</th>
                                                <th className="px-4 pb-3 text-right">Conversion</th>
                                                <th className="px-4 pb-3">Gap Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {supplyDemand.map((item, idx) => {
                                                const isSupplyGap = item.searches > 0 && (item.activeVendors === 0 || item.activeServices === 0);
                                                return (
                                                    <tr key={idx} className="border-b border-slate-200 text-slate-700">
                                                        <td className="px-4 py-3.5 font-bold text-slate-900">{item.location}</td>
                                                        <td className="px-4 py-3.5 text-right font-bold text-slate-900">{item.searches}</td>
                                                        <td className="px-4 py-3.5 text-right text-slate-700">{item.tripBuilds}</td>
                                                        <td className="px-4 py-3.5 text-right text-slate-700">{item.bookings}</td>
                                                        <td className="px-4 py-3.5 text-right text-emerald-700 font-bold">{item.activeVendors}</td>
                                                        <td className="px-4 py-3.5 text-right text-emerald-800 font-bold">{item.activeServices}</td>
                                                        <td className="px-4 py-3.5 text-right font-black text-emerald-700">{item.conversionRate}</td>
                                                        <td className="px-4 py-3.5 whitespace-nowrap">
                                                            {isSupplyGap ? (
                                                                <span className="px-2.5 py-1 rounded-full text-[9px] font-bold uppercase bg-red-50 text-red-700 border border-red-200 animate-pulse">
                                                                    Supply Gap
                                                                </span>
                                                            ) : (
                                                                <span className="px-2.5 py-1 rounded-full text-[9px] font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                    Healthy
                                                                </span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>

                        {/* Vendors General Performance Directory */}
                        <div className="bg-white border border-slate-200 rounded-3xl p-6">
                            <Typography variant="h3" className="text-base font-black text-emerald-700 uppercase tracking-widest mb-6">
                                Individual Vendor Funnel Performance
                            </Typography>
                            {vendorsPerformance.length === 0 ? (
                                <p className="text-xs text-slate-500 py-6">No vendor metrics logged.</p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs border-collapse">
                                        <thead>
                                            <tr className="border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                                                <th className="px-4 pb-3">Vendor Business Name</th>
                                                <th className="px-4 pb-3 text-right">Profile Views</th>
                                                <th className="px-4 pb-3 text-right">Service Views</th>
                                                <th className="px-4 pb-3 text-right">Added to Trip</th>
                                                <th className="px-4 pb-3 text-right">Booking Requests</th>
                                                <th className="px-4 pb-3 text-right">Acceptance Rate</th>
                                                <th className="px-4 pb-3">Verification Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {vendorsPerformance.map((vendor, idx) => (
                                                <tr key={idx} className="border-b border-slate-200 text-slate-700">
                                                    <td className="px-4 py-3.5 font-bold text-slate-900">{vendor.businessName}</td>
                                                    <td className="px-4 py-3.5 text-right font-bold text-slate-900">{vendor.profileViews}</td>
                                                    <td className="px-4 py-3.5 text-right text-slate-700">{vendor.serviceViews}</td>
                                                    <td className="px-4 py-3.5 text-right text-slate-700">{vendor.addedToTrips}</td>
                                                    <td className="px-4 py-3.5 text-right text-amber-700 font-black">{vendor.totalRequests}</td>
                                                    <td className="px-4 py-3.5 text-right text-emerald-700 font-black">{vendor.acceptanceRate ?? "—"}</td>
                                                    <td className="px-4 py-3.5 whitespace-nowrap">
                                                        <span className={`px-2.5 py-1 rounded-full text-[9px] font-bold uppercase ${
                                                            vendor.isVerified ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-slate-100 text-slate-600"
                                                        }`}>
                                                            {vendor.isVerified ? "Verified" : "Unverified"}
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {activeTab === "referrals" && (
                    <div className="space-y-8">
                        <div className="bg-white border border-slate-200 rounded-3xl p-6">
                            <Typography variant="h3" className="text-base font-black text-emerald-700 uppercase tracking-widest mb-6">
                                Vendor Referral Performance
                            </Typography>
                            {referralData.length === 0 ? (
                                <p className="text-xs text-slate-500 py-6">No referral conversions captured yet.</p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs border-collapse">
                                        <thead>
                                            <tr className="border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                                                <th className="px-4 pb-3">Referral Code</th>
                                                <th className="px-4 pb-3">Referred Vendor</th>
                                                <th className="px-4 pb-3 text-right">Referred Visitors</th>
                                                <th className="px-4 pb-3 text-right">Trip Builds</th>
                                                <th className="px-4 pb-3 text-right">Booking Requests</th>
                                                <th className="px-4 pb-3 text-right">Conversion</th>
                                                <th className="px-4 pb-3 text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {referralData.map((item, idx) => (
                                                <tr key={idx} className="border-b border-slate-200 text-slate-700">
                                                    <td className="px-4 py-3 font-semibold text-slate-900">{item.referralCode}</td>
                                                    <td className="px-4 py-3 text-slate-600">{item.vendorName}</td>
                                                    <td className="px-4 py-3 text-right font-bold text-slate-900">{item.visitors}</td>
                                                    <td className="px-4 py-3 text-right text-slate-700">{item.tripBuilds}</td>
                                                    <td className="px-4 py-3 text-right text-slate-700">{item.bookings}</td>
                                                    <td className="px-4 py-3 text-right font-black text-emerald-700">{item.conversionRate}</td>
                                                    <td className="px-4 py-3 text-right">
                                                        <Button
                                                            onClick={() => {
                                                                const link = `${window.location.origin}/?ref=${item.referralCode}`;
                                                                navigator.clipboard.writeText(link);
                                                                alert(`Referred link copied: ${link}`);
                                                            }}
                                                            className="bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-800 h-8 px-3 rounded-lg text-[10px] font-bold"
                                                        >
                                                            Copy Link
                                                        </Button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}
                </div>
            </main>

            {/* Campaign Creation Modal */}
            {showCampaignModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
                    <div className="bg-white border border-slate-200 w-full max-w-lg rounded-3xl p-6 relative shadow-2xl">
                        <button
                            onClick={() => setShowCampaignModal(false)}
                            className="absolute top-4 right-4 text-slate-600 hover:text-slate-900 font-bold"
                        >
                            ✕
                        </button>
                        <h3 className="text-lg font-black text-slate-900 mb-4">Create Marketing Campaign</h3>
                        <form onSubmit={handleCreateCampaign} className="space-y-4">
                            <div>
                                <label className="block text-slate-600 text-xs font-bold uppercase mb-1">Campaign Name</label>
                                <input
                                    type="text"
                                    required
                                    value={newCampaign.name}
                                    onChange={(e) => setNewCampaign({ ...newCampaign, name: e.target.value })}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 text-xs focus:outline-none focus:border-emerald-600"
                                    placeholder="e.g. Kasol Taxi Monsoon Promo"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-slate-600 text-xs font-bold uppercase mb-1">Channel</label>
                                    <select
                                        value={newCampaign.channel}
                                        onChange={(e) => setNewCampaign({ ...newCampaign, channel: e.target.value })}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 text-xs focus:outline-none focus:border-emerald-600"
                                    >
                                        <option value="google_ads">Google Ads</option>
                                        <option value="facebook_ads">Facebook Ads</option>
                                        <option value="instagram_organic">Instagram Organic</option>
                                        <option value="referral">Referral Code</option>
                                        <option value="whatsapp">WhatsApp Broadcast</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-slate-600 text-xs font-bold uppercase mb-1">UTM Campaign Code</label>
                                    <input
                                        type="text"
                                        required
                                        value={newCampaign.utmCampaign}
                                        onChange={(e) => setNewCampaign({ ...newCampaign, utmCampaign: e.target.value })}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 text-xs focus:outline-none focus:border-emerald-600"
                                        placeholder="e.g. monsoon_kasol_2026"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-slate-600 text-xs font-bold uppercase mb-1">Budget (₹)</label>
                                    <input
                                        type="number"
                                        value={newCampaign.budget}
                                        onChange={(e) => setNewCampaign({ ...newCampaign, budget: e.target.value })}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 text-xs focus:outline-none focus:border-emerald-600"
                                        placeholder="5000"
                                    />
                                </div>
                                <div>
                                    <label className="block text-slate-600 text-xs font-bold uppercase mb-1">Actual Spend (₹)</label>
                                    <input
                                        type="number"
                                        value={newCampaign.actualSpend}
                                        onChange={(e) => setNewCampaign({ ...newCampaign, actualSpend: e.target.value })}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 text-xs focus:outline-none focus:border-emerald-600"
                                        placeholder="2400"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-slate-600 text-xs font-bold uppercase mb-1">Target Location</label>
                                    <input
                                        type="text"
                                        value={newCampaign.targetLocation}
                                        onChange={(e) => setNewCampaign({ ...newCampaign, targetLocation: e.target.value })}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 text-xs focus:outline-none focus:border-emerald-600"
                                        placeholder="Kasol"
                                    />
                                </div>
                                <div>
                                    <label className="block text-slate-600 text-xs font-bold uppercase mb-1">Target Route</label>
                                    <input
                                        type="text"
                                        value={newCampaign.targetRoute}
                                        onChange={(e) => setNewCampaign({ ...newCampaign, targetRoute: e.target.value })}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 text-xs focus:outline-none focus:border-emerald-600"
                                        placeholder="Mandi - Kasol"
                                    />
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-4">
                                <Button
                                    type="button"
                                    onClick={() => setShowCampaignModal(false)}
                                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 px-5 rounded-xl text-xs"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold py-2.5 px-5 rounded-xl text-xs shadow-md shadow-emerald-700/20"
                                >
                                    Create Campaign
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Bulk Approval Safety Confirmation Modal */}
            {showBulkConfirmModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
                    <div className="bg-white border border-slate-200 w-full max-w-md rounded-3xl p-6 relative shadow-2xl space-y-4">
                        <button
                            type="button"
                            onClick={() => setShowBulkConfirmModal(false)}
                            className="absolute top-4 right-4 text-slate-600 hover:text-slate-900 font-bold text-sm"
                        >
                            ✕
                        </button>
                        <div className="flex items-center gap-3 text-amber-700">
                            <div className="p-2.5 rounded-2xl bg-amber-50 border border-amber-200 text-xl">
                                ⚠️
                            </div>
                            <div>
                                <h3 className="text-base font-black text-slate-900">Confirm Bulk Approval</h3>
                                <p className="text-xs text-slate-600">Operational Oversight Check</p>
                            </div>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-4 rounded-2xl border border-slate-200">
                            You are about to bulk-approve <strong className="text-emerald-700 font-black">{pendingServices.length} pending services</strong> simultaneously. Approved services will instantly become searchable and bookable by travelers.
                        </p>
                        <div className="flex justify-end gap-3 pt-2">
                            <Button
                                type="button"
                                onClick={() => setShowBulkConfirmModal(false)}
                                className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 px-4 rounded-xl text-xs"
                            >
                                Cancel &amp; Review Manually
                            </Button>
                            <Button
                                type="button"
                                onClick={handleBulkApproveServices}
                                disabled={isBulkApproving}
                                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 px-5 rounded-xl text-xs shadow-md shadow-emerald-700/10 disabled:opacity-50"
                            >
                                {isBulkApproving ? "Approving All..." : "Yes, Approve All"}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
