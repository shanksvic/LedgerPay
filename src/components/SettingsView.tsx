import { Check, Copy, Save, Terminal, Upload } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import type { BusinessProfileDTO } from '../types/invoice.ts';

interface SettingsViewProps {
  businessProfile: BusinessProfileDTO | null;
  userEmail: string;
  paystackConfigured: boolean;
  onSaveProfile: (profile: BusinessProfileDTO) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function SettingsView({
  businessProfile,
  userEmail,
  paystackConfigured,
  onSaveProfile,
  onNotify,
}: SettingsViewProps) {
  const [businessName, setBusinessName] = useState(businessProfile?.businessName ?? '');
  const [businessEmail, setBusinessEmail] = useState(
    businessProfile?.businessEmail ?? userEmail,
  );
  const [businessAddress, setBusinessAddress] = useState(
    businessProfile?.businessAddress ?? '',
  );
  const [logoUrl, setLogoUrl] = useState(businessProfile?.logoUrl ?? '');
  const [saving, setSaving] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const webhookUrl = `${window.location.origin}/api/webhooks/paystack`;

  const handleLogoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSize = 220;
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setLogoUrl(canvas.toDataURL('image/png'));
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveProfile({
        businessName: businessName.trim(),
        businessEmail: businessEmail.trim(),
        businessAddress: businessAddress.trim(),
        logoUrl: logoUrl.trim(),
      });
      onNotify('Business profile saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const copyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      onNotify(webhookUrl);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Business Branding Form */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-6 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200"
      >
        <div className="p-5 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">Default Business Profile</h2>
          <p className="text-xs text-slate-500 mt-1">
            Pre-fills your company details and logo on every new invoice.
          </p>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-4">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="Business logo"
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-md border border-slate-200 object-contain bg-slate-50"
              />
            ) : (
              <div className="h-14 w-14 rounded-md border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-xs text-slate-400">
                Logo
              </div>
            )}
            <div className="space-y-1">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload Logo Image</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="sr-only"
                />
              </label>
              {logoUrl && (
                <button
                  type="button"
                  onClick={() => setLogoUrl('')}
                  className="block text-xs text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  Remove logo
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Business Name
            </label>
            <input
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Acme Studio Ltd"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Billing Email
            </label>
            <input
              type="email"
              required
              value={businessEmail}
              onChange={(e) => setBusinessEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Registered Address
            </label>
            <textarea
              rows={3}
              value={businessAddress}
              onChange={(e) => setBusinessAddress(e.target.value)}
              placeholder="14 Adeola Odeku Street, Victoria Island, Lagos"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-emerald-600"
            />
          </div>
        </div>

        <div className="p-5 sm:p-6 bg-slate-50 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Save Business Profile'}</span>
          </button>
        </div>
      </form>

      {/* Paystack Webhook & Local Testing Guide */}
      <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="p-5 sm:p-6 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Paystack API &amp; Webhook Setup
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {paystackConfigured
                ? 'Live Paystack secret key detected on server. Payment Requests sync directly to Paystack.'
                : 'Running in Built-in Test Mode until PAYSTACK_SECRET_KEY is configured in environment secrets.'}
            </p>
          </div>
          <span
            className={`px-2.5 py-1 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${
              paystackConfigured
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
          >
            {paystackConfigured ? 'Live Keys Active' : 'Test Mode Active'}
          </span>
        </div>

        <div className="p-5 sm:p-6 space-y-5 text-xs text-slate-600">
          <div>
            <p className="font-semibold text-slate-900 mb-1.5">1. Webhook Endpoint URL</p>
            <p className="mb-2">
              Register this endpoint in your Paystack Dashboard under{' '}
              <span className="font-medium text-slate-800">Settings → API Keys &amp; Webhooks</span>.
              It verifies <code className="font-mono text-slate-800">x-paystack-signature</code> via
              HMAC-SHA512 on raw request bodies.
            </p>
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
              <code className="font-mono text-xs text-slate-800 truncate flex-1">
                {webhookUrl}
              </code>
              <button
                type="button"
                onClick={copyWebhook}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedWebhook ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div>
            <p className="font-semibold text-slate-900 mb-1.5 flex items-center gap-1.5">
              <Terminal className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>2. Test Webhooks Locally (ngrok or Paystack CLI)</span>
            </p>
            <pre className="bg-slate-900 text-slate-100 rounded-md p-3.5 font-mono text-[11px] leading-relaxed overflow-x-auto">
{`# Option A: Forward local port 3000 with ngrok
ngrok http 3000
# Paste https://<your-id>.ngrok-free.app/api/webhooks/paystack in Paystack

# Option B: Forward events with Paystack CLI
paystack login
paystack webhooks listen --forward-to http://localhost:3000/api/webhooks/paystack`}
            </pre>
          </div>

          <div>
            <p className="font-semibold text-slate-900 mb-1.5">3. Required Server Environment Secrets</p>
            <p className="leading-relaxed">
              Add <code className="font-mono text-slate-800">PAYSTACK_SECRET_KEY</code> and{' '}
              <code className="font-mono text-slate-800">PAYSTACK_PUBLIC_KEY</code> in AI Studio
              Secrets (or <code className="font-mono text-slate-800">.env</code> locally). All
              Paystack API calls and HMAC signature checks execute strictly on the server.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
