import { Check, Copy, Save, ShieldCheck, Upload } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import type { BusinessProfileDTO } from '../types/invoice.ts';

interface SettingsViewProps {
  businessProfile: BusinessProfileDTO | null;
  userEmail: string;
  paystackConfigured: boolean;
  onSaveProfile: (profile: BusinessProfileDTO) => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string, title?: string) => void;
}

export function SettingsView({
  businessProfile,
  userEmail,
  paystackConfigured,
  onSaveProfile,
  onNotify,
  onError,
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
      img.onerror = () => {
        onError('The selected file could not be loaded as an image.', 'Logo Upload Error');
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
      onError(
        err instanceof Error ? err.message : 'Failed to save business profile.',
        'Profile Error',
      );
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
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#171726]"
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
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#171726]"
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
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#171726]"
            />
          </div>
        </div>

        <div className="p-5 sm:p-6 bg-slate-50 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#171726] hover:bg-[#25243d] rounded-full transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Save Business Profile'}</span>
          </button>
        </div>
      </form>

      {/* Paystack Connection & Webhook Summary (Zero Code Blocks) */}
      <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="p-5 sm:p-6 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Paystack Payment Setup
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {paystackConfigured
                ? 'Live Paystack credentials are active. Invoices sync directly to your Paystack account.'
                : 'Built-in Test Mode is active until your Paystack secret key is configured.'}
            </p>
          </div>
          <span
            className={`px-2.5 py-1 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${
              paystackConfigured
                ? 'bg-[#171726] text-white border-[#171726]'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
          >
            {paystackConfigured ? 'Live Keys Active' : 'Test Mode Active'}
          </span>
        </div>

        <div className="p-5 sm:p-6 space-y-5 text-xs text-slate-600">
          <div>
            <p className="font-semibold text-slate-900 mb-1.5">1. Webhook Notification URL</p>
            <p className="mb-2 leading-relaxed">
              Add this URL inside your Paystack Dashboard under{' '}
              <span className="font-medium text-slate-800">Settings → API Keys &amp; Webhooks</span>{' '}
              so paid invoices update automatically upon settlement.
            </p>
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
              <span className="font-mono text-xs text-slate-800 truncate flex-1">
                {webhookUrl}
              </span>
              <button
                type="button"
                onClick={copyWebhook}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#171726] hover:text-[#25243d] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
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

          <div className="space-y-1.5">
            <p className="font-semibold text-slate-900 flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#171726]" aria-hidden="true" />
              <span>2. How Settlement Verification Works</span>
            </p>
            <p className="leading-relaxed">
              Every incoming Paystack payment notification is checked against your server secret
              signature before marking an invoice as Paid and recording its receipt reference.
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="font-semibold text-slate-900">3. Switching to Live Payments</p>
            <p className="leading-relaxed">
              Add your Paystack secret and public keys in the project Secrets panel to switch from
              Built-in Test Mode to live Paystack Payment Requests.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
