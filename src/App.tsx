import {
  Bot,
  FilePlus2,
  FileText,
  LogOut,
  Menu,
  Receipt,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ClientsView } from './components/ClientsView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { ErrorPopup } from './components/ErrorPopup.tsx';
import { InvoiceBuilder } from './components/InvoiceBuilder.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { NeonChatView } from './components/NeonChatView.tsx';
import { PublicInvoicePage } from './components/PublicInvoicePage.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import {
  askNeonInvoiceStream,
  deleteClient,
  deleteInvoice,
  fetchClients,
  fetchConfigStatus,
  fetchInvoices,
  fetchWorkspaceMe,
  finalizeInvoice,
  saveBusinessProfile,
  saveInvoice,
} from './lib/api.ts';
import type {
  BusinessProfileDTO,
  ClientDTO,
  InvoiceDraftInput,
  InvoiceDTO,
  NeonProgressEvent,
} from './types/invoice.ts';

type WorkspaceTab = 'invoices' | 'neon' | 'builder' | 'clients' | 'settings';

function parsePublicInvoiceId(pathname: string): string | null {
  const match = pathname.match(/^\/invoice\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function WorkspaceShell() {
  const { user, loading: authLoading, authError, signInWithGoogle, logout, getIdToken } =
    useAuth();

  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('invoices');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [invoices, setInvoices] = useState<InvoiceDTO[]>([]);
  const [clients, setClients] = useState<ClientDTO[]>([]);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfileDTO | null>(null);
  const [nextInvoiceNumber, setNextInvoiceNumber] = useState('INV-2026-001');
  const [paystackConfigured, setPaystackConfigured] = useState(false);

  const [loadingData, setLoadingData] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceDTO | null>(null);
  const [aiDraft, setAiDraft] = useState<InvoiceDraftInput | null>(null);
  const [aiDraftSeq, setAiDraftSeq] = useState(0);
  const [preselectedClient, setPreselectedClient] = useState<ClientDTO | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorPopup, setErrorPopup] = useState<{ title: string; message: string } | null>(
    null,
  );

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  const showError = useCallback((message: string, title = 'Something went wrong') => {
    setErrorPopup({ title, message });
  }, []);

  useEffect(() => {
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;

      // Ignore DOM Events (e.g., WebSocket error/close events) and aborted fetches
      if (typeof Event !== 'undefined' && reason instanceof Event) {
        event.preventDefault();
        return;
      }
      if (reason instanceof Error && reason.name === 'AbortError') {
        event.preventDefault();
        return;
      }

      const rawMsg =
        reason instanceof Error
          ? reason.message
          : typeof reason === 'string'
            ? reason
            : '';
      const lower = rawMsg.toLowerCase();

      // Ignore benign dev-server / browser extension WebSocket & HMR noise
      if (
        !rawMsg ||
        lower.includes('websocket') ||
        lower.includes('web socket') ||
        lower.includes('vite') ||
        lower.includes('hmr') ||
        lower.includes('ws://') ||
        lower.includes('wss://') ||
        lower.includes('resizeobserver')
      ) {
        event.preventDefault();
        return;
      }

      setErrorPopup({
        title: 'Unexpected Error',
        message: rawMsg,
      });
    };
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    return () => window.removeEventListener('unhandledrejection', onUnhandledRejection);
  }, []);

  const navigate = useCallback((to: string) => {
    window.history.pushState({}, '', to);
    setPathname(to);
  }, []);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const publicInvoiceId = parsePublicInvoiceId(pathname);

  const loadWorkspaceData = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      const token = await getIdToken();
      const [me, invRes, clientRes, cfg] = await Promise.all([
        fetchWorkspaceMe(token),
        fetchInvoices(token),
        fetchClients(token),
        fetchConfigStatus(),
      ]);
      setBusinessProfile(me.businessProfile);
      setNextInvoiceNumber(invRes.nextInvoiceNumber || me.nextInvoiceNumber);
      setInvoices(invRes.invoices);
      setClients(clientRes.clients);
      setPaystackConfigured(cfg.paystackConfigured);
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'Failed to load workspace data.',
        'Workspace Load Error',
      );
    } finally {
      setLoadingData(false);
    }
  }, [user, getIdToken, showError]);

  useEffect(() => {
    if (user && !publicInvoiceId) {
      loadWorkspaceData();
    }
  }, [user, publicInvoiceId, loadWorkspaceData]);

  // Public Client Invoice View (/invoice/:id) — accessible without signing in
  if (publicInvoiceId) {
    return (
      <PublicInvoicePage
        publicId={publicInvoiceId}
        showBackToDashboard={Boolean(user)}
        onBackToDashboard={() => {
          navigate('/');
          if (user) loadWorkspaceData();
        }}
      />
    );
  }

  // Auth Loading State
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] flex items-center justify-center">
        <div className="text-xs font-medium text-slate-500">Loading LedgerPay...</div>
      </div>
    );
  }

  // Public Marketing Landing Page when Signed Out
  if (!user) {
    return <LandingPage onSignIn={signInWithGoogle} authError={authError} />;
  }

  const handleSaveInvoice = async (draft: InvoiceDraftInput) => {
    const token = await getIdToken();
    const res = await saveInvoice(token, draft);
    setNextInvoiceNumber(res.nextInvoiceNumber);
    await loadWorkspaceData();
    return res.invoice;
  };

  const handleFinalizeInvoice = async (invoiceId: number) => {
    const token = await getIdToken();
    await finalizeInvoice(token, invoiceId);
    await loadWorkspaceData();
  };

  const handleDeleteInvoice = async (invoiceId: number) => {
    const token = await getIdToken();
    const res = await deleteInvoice(token, invoiceId);
    setNextInvoiceNumber(res.nextInvoiceNumber);
    await loadWorkspaceData();
  };

  const handleDeleteClient = async (clientId: number) => {
    const token = await getIdToken();
    await deleteClient(token, clientId);
    await loadWorkspaceData();
  };

  const handleSaveProfile = async (profile: BusinessProfileDTO) => {
    const token = await getIdToken();
    const res = await saveBusinessProfile(token, profile);
    setBusinessProfile(res.businessProfile);
  };

  const handleAskNeon = async (
    messages: Array<{ role: 'user' | 'assistant'; text: string }>,
    onProgress: (progress: NeonProgressEvent) => void,
  ) => {
    const token = await getIdToken();
    return askNeonInvoiceStream(token, messages, onProgress);
  };

  const openNewInvoice = (client: ClientDTO | null = null) => {
    setEditingInvoice(null);
    setAiDraft(null);
    setPreselectedClient(client);
    setActiveTab('builder');
    setMobileMenuOpen(false);
  };

  const openAiDraftInEditor = (draft: InvoiceDraftInput) => {
    setEditingInvoice(null);
    setPreselectedClient(null);
    setAiDraft(draft);
    setAiDraftSeq((prev) => prev + 1);
    setActiveTab('builder');
    setMobileMenuOpen(false);
    notify('Neon draft loaded into the invoice editor.');
  };

  const navItems: Array<{ id: WorkspaceTab; label: string; icon: typeof FileText }> = [
    { id: 'invoices', label: 'Invoices', icon: FileText },
    { id: 'neon', label: 'Ask Neon', icon: Bot },
    { id: 'builder', label: 'Create Invoice', icon: FilePlus2 },
    { id: 'clients', label: 'Clients', icon: Users },
    { id: 'settings', label: 'Settings & Webhooks', icon: Settings },
  ];

  const breadcrumbLabel: Record<WorkspaceTab, string> = {
    invoices: 'Invoices',
    neon: 'Ask Neon',
    builder: editingInvoice ? `Edit ${editingInvoice.invoiceNumber}` : 'New Invoice',
    clients: 'Clients',
    settings: 'Settings & Webhooks',
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 bg-white border-r border-slate-200">
        <div className="h-14 px-5 border-b border-slate-200 flex items-center gap-2.5">
          <div className="h-7 w-7 rounded-md bg-[#171726] text-white flex items-center justify-center shrink-0">
            <Receipt className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            LedgerPay
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'builder' && activeTab !== 'builder') {
                    openNewInvoice(null);
                  } else {
                    setActiveTab(item.id);
                  }
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-100 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-900 truncate">
              {user.displayName || 'Merchant Account'}
            </p>
            <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white h-full border-r border-slate-200 flex flex-col">
            <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display text-base font-bold text-slate-900">LedgerPay</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'builder') {
                        openNewInvoice(null);
                      } else {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md ${
                      active ? 'bg-slate-100 text-slate-900' : 'text-slate-600'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={logout}
                className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col lg:pl-60">
        {/* Top Bar Contract: Breadcrumb Left — Primary Action Right */}
        <header className="h-14 bg-white/95 backdrop-blur-sm lg:sticky lg:top-0 lg:z-20 border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline">Workspace</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {breadcrumbLabel[activeTab]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeTab !== 'builder' && (
              <button
                type="button"
                onClick={() => openNewInvoice(null)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#171726] hover:bg-[#25243d] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Invoice</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'invoices' && (
            <DashboardView
              invoices={invoices}
              loading={loadingData}
              onCreateNew={() => openNewInvoice(null)}
              onEditInvoice={(inv) => {
                setEditingInvoice(inv);
                setAiDraft(null);
                setPreselectedClient(null);
                setActiveTab('builder');
              }}
              onOpenPublicLink={(pubId) => navigate(`/invoice/${pubId}`)}
              onFinalizeInvoice={handleFinalizeInvoice}
              onDeleteInvoice={handleDeleteInvoice}
              onNotify={notify}
              onError={showError}
            />
          )}

          <div className={activeTab === 'neon' ? 'block' : 'hidden'}>
            <NeonChatView
              businessProfile={businessProfile}
              userEmail={user.email || ''}
              nextInvoiceNumber={nextInvoiceNumber}
              onSendPrompt={handleAskNeon}
              onOpenInEditor={openAiDraftInEditor}
              onGoToSettings={() => setActiveTab('settings')}
              onError={showError}
            />
          </div>

          {activeTab === 'builder' && (
            <InvoiceBuilder
              key={
                editingInvoice?.id ??
                (aiDraft ? `ai-${aiDraftSeq}` : (preselectedClient?.id ?? 'new'))
              }
              initialInvoice={editingInvoice}
              aiDraft={aiDraft}
              defaultInvoiceNumber={nextInvoiceNumber}
              businessProfile={businessProfile}
              clients={clients}
              preselectedClient={preselectedClient}
              userEmail={user.email || ''}
              onCancel={() => {
                setEditingInvoice(null);
                setAiDraft(null);
                setPreselectedClient(null);
                setActiveTab('invoices');
              }}
              onDraftWithNeon={() => setActiveTab('neon')}
              onSubmit={handleSaveInvoice}
              onOpenPublicLink={(pubId) => navigate(`/invoice/${pubId}`)}
              onNotify={notify}
              onError={showError}
            />
          )}

          {activeTab === 'clients' && (
            <ClientsView
              clients={clients}
              invoices={invoices}
              onCreateInvoiceForClient={(c) => openNewInvoice(c)}
              onDeleteClient={handleDeleteClient}
              onNotify={notify}
              onError={showError}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              businessProfile={businessProfile}
              userEmail={user.email || ''}
              paystackConfigured={paystackConfigured}
              onSaveProfile={handleSaveProfile}
              onNotify={notify}
              onError={showError}
            />
          )}
        </main>
      </div>

      {/* Non-intrusive Toast Banner */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-md shadow-lg">
          {toast}
        </div>
      )}

      {/* Custom Error Popup */}
      <ErrorPopup
        open={Boolean(errorPopup)}
        title={errorPopup?.title}
        message={errorPopup?.message ?? null}
        onClose={() => setErrorPopup(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <WorkspaceShell />
    </AuthProvider>
  );
}
