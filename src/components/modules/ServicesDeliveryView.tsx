import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Flag,
  Info,
  Package,
  Printer,
  Send,
  Truck,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

const SERVICE_CATEGORIES = [
  'All',
  'Printing',
  'Document Preparation',
  'Educational Supplies',
  'Packaging',
  'Local Services',
  'Delivery & Logistics',
] as const;

interface CuratedServiceProvider {
  id: string;
  listingId?: number;
  name: string;
  category: (typeof SERVICE_CATEGORIES)[number];
  provider: string;
  priceDisplay: string;
  turnaround: string;
  terms: string;
  deliverySupported: boolean;
}

const CURATED_SERVICES: CuratedServiceProvider[] = [
  {
    id: 'srv-print',
    name: 'Academic Report Printing & Spiral Binding',
    category: 'Printing',
    provider: 'Campus Print Collective (Verified Partner)',
    priceDisplay: 'Custom quote by page count',
    turnaround: 'Same-day campus pickup or local courier',
    terms: 'PDF/DOCX files reviewed for margins before printing. No copyrighted textbooks reproduced.',
    deliverySupported: true,
  },
  {
    id: 'srv-doc',
    name: 'Thesis Formatting & Citation Layout Check',
    category: 'Document Preparation',
    provider: 'Peer Editorial Desk',
    priceDisplay: 'Free peer review / Paid rush option',
    turnaround: '24–48 hours',
    terms: 'Formatting and bibliography layout assistance only—student retains full authorship.',
    deliverySupported: false,
  },
  {
    id: 'srv-supplies',
    name: 'Lab Notebooks, Drawing Instruments & Breadboard Kits',
    category: 'Educational Supplies',
    provider: 'Student STEM Co-op Store',
    priceDisplay: 'Student co-op pricing',
    turnaround: '1–3 business days',
    terms: 'Genuine student hardware & stationery kits with itemized receipt.',
    deliverySupported: true,
  },
  {
    id: 'srv-pack',
    name: 'Prototype & Science Fair Safe Packaging Kit',
    category: 'Packaging',
    provider: 'MakerSpace Packing Desk',
    priceDisplay: 'At-cost materials',
    turnaround: 'On-demand pickup',
    terms: 'Foam-lined boxes and anti-static bags for safely shipping electronics or models.',
    deliverySupported: true,
  },
  {
    id: 'srv-local',
    name: '3D Printing & Laser Cutting (Maker Access)',
    category: 'Local Services',
    provider: 'Community FabLab Directory',
    priceDisplay: 'Material cost + machine time',
    turnaround: '2–4 business days',
    terms: 'Submit STL/DXF files; safety review required for all hardware prototypes.',
    deliverySupported: false,
  },
  {
    id: 'srv-delivery',
    name: 'Local Courier & Campus Drop-Off Discovery',
    category: 'Delivery & Logistics',
    provider: 'External Delivery Partner Directory',
    priceDisplay: 'Carrier rates apply externally',
    turnaround: 'Varies by local carrier availability',
    terms: 'OlymGate helps coordinate addresses and pickup notes; live courier dispatch requires an external delivery provider.',
    deliverySupported: true,
  },
];

export const ServicesDeliveryView: React.FC = () => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedService, setSelectedService] = useState<CuratedServiceProvider | null>(null);
  const [pickupAddress, setPickupAddress] = useState('');
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [quotationNote, setQuotationNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const visibleServices = useMemo(() => {
    if (selectedCategory === 'All') return CURATED_SERVICES;
    return CURATED_SERVICES.filter((s) => s.category === selectedCategory);
  }, [selectedCategory]);

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService || !quotationNote.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const fallbackListingId = data?.marketplaceListings[0]?.id ?? 1;
      await apiFetch('/api/marketplace/orders', {
        method: 'POST',
        body: JSON.stringify({
          listingId: selectedService.listingId ?? fallbackListingId,
          deliveryMode: selectedService.deliverySupported ? 'local_delivery' : 'campus_pickup',
          quotationNote: `[${selectedService.name}] ${quotationNote.trim()}`,
          pickupAddress: pickupAddress.trim(),
          dropoffAddress: dropoffAddress.trim(),
          travelMode: 'DRIVING',
        }),
      });
      setQuotationNote('');
      setPickupAddress('');
      setDropoffAddress('');
      setSelectedService(null);
      await refreshWorkspace();
      setFeedback({
        type: 'success',
        text: 'Service inquiry recorded! Review your active requests below.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit service request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportDispute = async (label: string) => {
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'service_provider',
          targetLabel: label,
          reason: 'Student submitted a service quality or delivery dispute for review.',
        }),
      });
      setFeedback({
        type: 'success',
        text: `Dispute logged for "${label}". Our trust & safety queue has recorded your report.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not log dispute.',
      });
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      <div>
        <p className="meta-label">Student Services &amp; Logistics</p>
        <h1 className="mt-1 galaxy-heading text-2xl sm:text-3xl">Services &amp; Delivery</h1>
        <p className="mt-1 text-sm text-[var(--og-muted)]">
          Coordinate printing, document prep, supplies, packaging, local maker services, and delivery partner requests with clear terms.
        </p>
      </div>

      {/* Integration Transparency Notice (Section 17) */}
      <div className="galaxy-card p-4 flex items-start gap-3 border-sky-500/30">
        <Info className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
        <p className="text-xs text-[var(--og-text)] leading-relaxed">
          <strong className="text-[var(--og-text-strong)]">Service &amp; Delivery Transparency:</strong>{' '}
          {data?.paymentsEnabled
            ? 'Payment gateway is configured for verified listings.'
            : 'Online payment checkout and live third-party courier dispatch APIs are not connected in this deployment.'}{' '}
          Requests submitted here create a clear inquiry and pickup/drop-off brief so you can confirm final pricing and delivery directly with the service provider.
        </p>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        {SERVICE_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
              selectedCategory === cat
                ? 'bg-[var(--og-accent)] text-white'
                : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role="status"
          className={`galaxy-card px-4 py-3 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-500/40 text-emerald-300'
              : 'border-rose-500/40 text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Inquiry Form Drawer when a Service is Selected */}
      {selectedService && (
        <form onSubmit={handleSubmitInquiry} className="galaxy-card p-5 space-y-4 border-[var(--og-accent)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="meta-label">Request Service Quote</p>
              <h2 className="mt-0.5 text-base font-semibold text-[var(--og-text-strong)]">
                {selectedService.name} — {selectedService.provider}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setSelectedService(null)}
              className="galaxy-btn py-1 px-3 text-xs"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              placeholder="Pickup / Provider location (optional)"
              aria-label="Pickup location"
              className="galaxy-input"
            />
            <input
              type="text"
              value={dropoffAddress}
              onChange={(e) => setDropoffAddress(e.target.value)}
              placeholder="Delivery or campus drop-off point (optional)"
              aria-label="Drop-off location"
              className="galaxy-input"
            />
          </div>
          <textarea
            rows={3}
            required
            value={quotationNote}
            onChange={(e) => setQuotationNote(e.target.value)}
            placeholder="Describe your exact specs (e.g., 45 pages double-sided B&W spiral bound, needed by Thursday 4 PM)..."
            aria-label="Service request specifications"
            className="galaxy-input"
          />
          <div className="flex justify-end">
            <button type="submit" disabled={submitting} className="galaxy-btn-primary text-xs">
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Submitting...' : 'Send Service Inquiry'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Service Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visibleServices.map((srv) => (
          <article key={srv.id} className="galaxy-card p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="galaxy-chip">{srv.category}</span>
                {srv.deliverySupported ? (
                  <span className="text-[11px] text-emerald-400 inline-flex items-center gap-1">
                    <Truck className="w-3.5 h-3.5" /> Delivery inquiry available
                  </span>
                ) : (
                  <span className="text-[11px] text-[var(--og-muted)] inline-flex items-center gap-1">
                    <Printer className="w-3.5 h-3.5" /> Digital / In-person
                  </span>
                )}
              </div>
              <h2 className="text-base font-semibold text-[var(--og-text-strong)]">{srv.name}</h2>
              <p className="text-xs text-[var(--og-muted)]">
                {srv.provider} · {srv.priceDisplay} · {srv.turnaround}
              </p>
              <p className="text-xs text-[var(--og-text)] leading-relaxed">{srv.terms}</p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--og-border)]">
              <button
                type="button"
                onClick={() => handleReportDispute(srv.name)}
                className="text-xs text-[var(--og-muted)] hover:text-rose-400 inline-flex items-center gap-1 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report issue</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedService(srv)}
                className="galaxy-btn-primary py-1.5 px-3.5 text-xs"
              >
                Request Quote
              </button>
            </div>
          </article>
        ))}
      </div>

      {/* Recent Service Orders / Inquiries */}
      {data && data.serviceOrders.length > 0 && (
        <section className="galaxy-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-[var(--og-accent)]" />
            <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
              Your Active Service Inquiries ({data.serviceOrders.length})
            </h2>
          </div>
          <div className="space-y-2">
            {data.serviceOrders.slice(0, 5).map((ord) => (
              <div
                key={ord.id}
                className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--og-text-strong)]">
                    {ord.listingTitle}
                  </p>
                  <p className="text-[var(--og-muted)] truncate max-w-xl">{ord.quotationNote}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-emerald-400 font-medium capitalize">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {ord.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
