import {
  ArrowRight,
  Bot,
  Building2,
  FilePlus2,
  Loader2,
  RotateCcw,
  Send,
  Settings,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  calculateInvoiceTotals,
  formatMoney,
  type BusinessProfileDTO,
  type InvoiceDraftInput,
  type NeonChatMessage,
  type NeonInvoiceResponse,
  type NeonProgressEvent,
} from '../types/invoice.ts';

interface NeonChatViewProps {
  businessProfile: BusinessProfileDTO | null;
  userEmail: string;
  nextInvoiceNumber: string;
  onSendPrompt: (
    messages: Array<{ role: 'user' | 'assistant'; text: string }>,
    onProgress: (progress: NeonProgressEvent) => void,
  ) => Promise<NeonInvoiceResponse>;
  onOpenInEditor: (draft: InvoiceDraftInput) => void;
  onGoToSettings: () => void;
  onError: (message: string, title?: string) => void;
}

const STARTER_PROMPTS = [
  'Bill Adaeze Okafor (adaeze@northstar.ng) 450,000 for Brand Identity Design and 120,000 for Pitch Deck Layout, due in 7 days with 7.5% VAT.',
  'Create a USD invoice for Marcus Vance (marcus@atelier.co, +1 415 555 0198) for 2 months of Product Advisory at $1,800 each.',
  'Draft an invoice for a corporate website redesign project.',
];

function createMessageId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function NeonChatView({
  businessProfile,
  userEmail,
  nextInvoiceNumber,
  onSendPrompt,
  onOpenInEditor,
  onGoToSettings,
  onError,
}: NeonChatViewProps) {
  const [messages, setMessages] = useState<NeonChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState<NeonProgressEvent>({
    percentComplete: 0,
    percentLeft: 100,
    label: 'Starting Neon...',
  });
  const [activeDraft, setActiveDraft] = useState<InvoiceDraftInput | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  useEffect(() => {
    if (!sending) return;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev.percentComplete >= 88) return prev;
        const step = prev.percentComplete < 35 ? 3 : 1;
        const nextComplete = Math.min(88, prev.percentComplete + step);
        return {
          ...prev,
          percentComplete: nextComplete,
          percentLeft: 100 - nextComplete,
        };
      });
    }, 180);
    return () => window.clearInterval(timer);
  }, [sending]);

  const sendText = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    const userMsg: NeonChatMessage = {
      id: createMessageId(),
      role: 'user',
      text: trimmed,
    };

    const previousMessages = messages;
    const nextHistory = [...previousMessages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setProgress({
      percentComplete: 8,
      percentLeft: 92,
      label: 'Sending prompt to Neon...',
    });
    setSending(true);

    try {
      const apiMessages = nextHistory.map((m) => ({
        role: m.role,
        text: m.text,
      }));
      const result = await onSendPrompt(apiMessages, (serverProgress) => {
        setProgress((prev) => {
          const nextComplete = Math.max(prev.percentComplete, serverProgress.percentComplete);
          return {
            percentComplete: nextComplete,
            percentLeft: Math.max(0, 100 - nextComplete),
            label: serverProgress.label,
          };
        });
      });

      const assistantMsg: NeonChatMessage = {
        id: createMessageId(),
        role: 'assistant',
        text: result.assistantMessage,
        missingFields: result.missingFields,
        draft: result.invoiceDraft,
      };

      setMessages((prev) => [...prev, assistantMsg]);
      if (result.invoiceDraft) {
        setActiveDraft(result.invoiceDraft);
      }
    } catch (err) {
      setMessages(previousMessages);
      setInput(trimmed);
      setProgress({
        percentComplete: 0,
        percentLeft: 100,
        label: 'Starting Neon...',
      });
      onError(
        err instanceof Error ? err.message : 'Neon could not generate an invoice right now.',
        'Neon Assistant Error',
      );
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendText(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendText(input);
    }
  };

  const handleReset = () => {
    if (sending) return;
    setMessages([]);
    setActiveDraft(null);
    setInput('');
  };

  const activeTotals = activeDraft
    ? calculateInvoiceTotals({
        lineItems: activeDraft.lineItems,
        taxRatePercent: activeDraft.taxRatePercent,
        discountType: activeDraft.discountType,
        discountValue: activeDraft.discountValue,
      })
    : null;

  const hasSavedBusiness = Boolean(
    businessProfile?.businessName?.trim() && businessProfile?.businessEmail?.trim(),
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Conversational Thread & Prompt Composer */}
      <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg flex flex-col min-h-[560px] lg:h-[calc(100vh-8.5rem)]">
        {/* Conversation Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-md bg-[#171726] text-white flex items-center justify-center shrink-0">
              <Bot className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 truncate">
                Neon AI Assistant
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Describe your invoice and Neon builds it using your Business Profile.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleReset}
            disabled={sending || messages.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#171726] bg-white border border-slate-200 hover:bg-slate-100 rounded-full transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Chat</span>
          </button>
        </div>

        {/* Scrollable Message Thread */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {messages.length === 0 ? (
            <div className="space-y-6 py-2">
              <div className="space-y-2">
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  Tell Neon who you are billing and what for
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
                  Include the client&apos;s name, email, items, and amounts. Neon applies your saved
                  business details automatically, defaults to NGN unless another currency is named,
                  and asks if any required detail is missing.
                </p>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-medium text-slate-500">Try a prompt example</p>
                <div className="space-y-2">
                  {STARTER_PROMPTS.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => void sendText(example)}
                      className="w-full text-left px-4 py-3 text-xs sm:text-sm text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors flex items-start justify-between gap-3 cursor-pointer"
                    >
                      <span className="leading-relaxed">{example}</span>
                      <ArrowRight
                        className="h-4 w-4 text-slate-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              const msgDraftTotals = msg.draft
                ? calculateInvoiceTotals({
                    lineItems: msg.draft.lineItems,
                    taxRatePercent: msg.draft.taxRatePercent,
                    discountType: msg.draft.discountType,
                    discountValue: msg.draft.discountValue,
                  })
                : null;

              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`rounded-lg px-4 py-3 text-sm leading-relaxed ${
                      isUser
                        ? 'bg-slate-900 text-white max-w-[85%]'
                        : 'bg-slate-50 border border-slate-200 text-slate-800 max-w-[94%] space-y-3'
                    }`}
                  >
                    <p className="whitespace-pre-line">{msg.text}</p>

                    {!isUser && msg.missingFields && msg.missingFields.length > 0 && (
                      <div className="pt-2.5 border-t border-slate-200 space-y-1.5">
                        <p className="text-xs font-semibold text-slate-700">
                          Details needed to finish:
                        </p>
                        <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4">
                          {msg.missingFields.map((field) => (
                            <li key={field}>{field}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {!isUser && msg.draft && msgDraftTotals && (
                      <div className="pt-3 border-t border-slate-200 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <div className="flex items-center gap-2 font-mono">
                            <span className="font-semibold text-slate-800">
                              {msg.draft.invoiceNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Due {msg.draft.dueDate}</span>
                          </div>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {formatMoney(msgDraftTotals.totalSubunit, msg.draft.currency)}
                          </span>
                        </div>

                        <div className="text-xs text-slate-600 space-y-1">
                          <p className="font-medium text-slate-900">
                            Bill to: {msg.draft.clientName} ({msg.draft.clientEmail})
                          </p>
                          <p>
                            {msg.draft.lineItems.length}{' '}
                            {msg.draft.lineItems.length === 1 ? 'line item' : 'line items'}
                            {msg.draft.taxRatePercent > 0
                              ? ` · ${msg.draft.taxRatePercent}% tax`
                              : ''}
                            {msg.draft.discountValue > 0
                              ? ` · Discount applied`
                              : ''}
                          </p>
                        </div>

                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => onOpenInEditor(msg.draft!)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#171726] hover:bg-[#25243d] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Open in Invoice Editor</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="w-full max-w-sm bg-slate-50 border border-slate-200 rounded-lg px-4 py-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin text-[#171726] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-medium text-slate-700 truncate">
                      {progress.label}
                    </span>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#171726] tabular-nums whitespace-nowrap shrink-0">
                    {progress.percentLeft}% left
                  </span>
                </div>

                <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full w-full bg-[#171726] origin-left transition-transform duration-150 ease-out"
                    style={{
                      transform: `scaleX(${Math.max(0.05, progress.percentComplete / 100)})`,
                    }}
                  />
                </div>

                <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                  {progress.percentComplete}% complete
                </p>
              </div>
            </div>
          )}

          <div ref={threadEndRef} />
        </div>

        {/* Prompt Composer */}
        <form onSubmit={handleSubmit} className="p-4 border-t border-slate-200 bg-slate-50">
          <div className="flex items-end gap-3">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={sending}
              placeholder="e.g. Invoice Acme Logistics (accounts@acmelogistics.ng) 250,000 for Q1 freight audit, due in 14 days..."
              className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-[#171726]/15 focus:border-[#171726] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#171726] hover:bg-[#25243d] rounded-full transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Send</span>
            </button>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Press Enter to send, Shift + Enter for a new line.
          </p>
        </form>
      </section>

      {/* Right: Business Profile Context & In-Chat Live Draft Summary */}
      <aside className="lg:col-span-5 lg:sticky lg:top-20 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        {/* Saved Business Context */}
        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Building2 className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span>Business Context from Settings</span>
            </div>
            <button
              type="button"
              onClick={onGoToSettings}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#171726] hover:text-[#25243d] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{hasSavedBusiness ? 'Edit' : 'Set Up'}</span>
            </button>
          </div>

          {hasSavedBusiness ? (
            <div className="text-xs text-slate-600 space-y-1">
              <p className="font-semibold text-slate-900">{businessProfile?.businessName}</p>
              <p>{businessProfile?.businessEmail}</p>
              {businessProfile?.businessAddress && (
                <p className="text-slate-500">{businessProfile.businessAddress}</p>
              )}
              <p className="pt-1 font-mono text-[11px] text-slate-500">
                Next Invoice: {nextInvoiceNumber}
              </p>
            </div>
          ) : (
            <div className="text-xs text-slate-600 space-y-1.5">
              <p className="leading-relaxed">
                No default business name is saved in Settings yet. Neon will use{' '}
                <span className="font-medium text-slate-800">{userEmail}</span> or ask for your
                company name in chat.
              </p>
            </div>
          )}
        </div>

        {/* Live Draft Summary or Prompt Checklist */}
        {activeDraft && activeTotals ? (
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Draft Preview</h3>
                <p className="text-xs font-mono text-slate-500 mt-0.5">
                  {activeDraft.invoiceNumber} · {activeDraft.currency}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-slate-500">Total Due</p>
                <p className="text-base font-mono font-bold text-slate-900 tabular-nums">
                  {formatMoney(activeTotals.totalSubunit, activeDraft.currency)}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-slate-400">Bill To</p>
                <p className="font-medium text-slate-900 mt-0.5">{activeDraft.clientName}</p>
                <p className="text-slate-600 truncate">{activeDraft.clientEmail}</p>
                {activeDraft.clientPhone && (
                  <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                    {activeDraft.clientPhone}
                  </p>
                )}
              </div>
              <div className="text-right font-mono">
                <p className="font-sans text-slate-400">Dates</p>
                <p className="text-slate-700 mt-0.5">Issued {activeDraft.issueDate}</p>
                <p className="text-slate-900 font-medium">Due {activeDraft.dueDate}</p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <p className="text-xs font-medium text-slate-500">Line Items</p>
              <div className="space-y-2">
                {activeDraft.lineItems.map((item, idx) => {
                  const lineTotal = activeTotals.computedItems[idx]?.lineTotalSubunit ?? 0;
                  return (
                    <div
                      key={`${item.name}-${idx}`}
                      className="flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 truncate">{item.name}</p>
                        <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {item.quantity} ×{' '}
                          {formatMoney(Math.round(item.unitPrice * 100), activeDraft.currency)}
                        </p>
                      </div>
                      <span className="font-mono font-medium text-slate-900 tabular-nums shrink-0">
                        {formatMoney(lineTotal, activeDraft.currency)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-1 text-xs font-mono tabular-nums">
              <div className="flex justify-between text-slate-500">
                <span className="font-sans">Subtotal</span>
                <span>{formatMoney(activeTotals.subtotalSubunit, activeDraft.currency)}</span>
              </div>
              {activeTotals.discountSubunit > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span className="font-sans">Discount</span>
                  <span>
                    -{formatMoney(activeTotals.discountSubunit, activeDraft.currency)}
                  </span>
                </div>
              )}
              {activeTotals.taxSubunit > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span className="font-sans">Tax ({activeDraft.taxRatePercent}%)</span>
                  <span>{formatMoney(activeTotals.taxSubunit, activeDraft.currency)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-slate-900 pt-1.5 border-t border-slate-100">
                <span className="font-sans">Total Due</span>
                <span>{formatMoney(activeTotals.totalSubunit, activeDraft.currency)}</span>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => onOpenInEditor(activeDraft)}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#171726] hover:bg-[#25243d] rounded-full transition-colors cursor-pointer"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                <span>Open Pre-filled Invoice in Editor</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">What Neon Needs From You</h3>
            <ul className="space-y-2 text-xs text-slate-600 leading-relaxed list-disc pl-4">
              <li>Client full name and email address (plus optional phone number).</li>
              <li>Service or product descriptions, quantities, and prices.</li>
              <li>Currency if not NGN (supports NGN, GHS, KES, ZAR, or USD).</li>
              <li>Optional tax rate, discount, due date, or payment notes.</li>
            </ul>
            <p className="text-xs text-slate-500 pt-1 leading-relaxed">
              Once ready, click <span className="font-medium text-slate-800">Open in Invoice Editor</span>{' '}
              to review the A4 sheet, download a PDF, or generate a Paystack payment link.
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
