import React, { useState } from 'react';
import { Package, Plus, ShieldCheck, Truck } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

const LISTING_TYPES = [
  { id: 'all', label: 'All Listings' },
  { id: 'textbook', label: 'Used Textbooks' },
  { id: 'senior_notes', label: 'Senior Notes' },
  { id: 'printing', label: 'Printing & Binding' },
  { id: 'bookstore', label: 'Bookstores & Stationery' },
];

export const MarketplaceServiceView: React.FC = () => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const [filterType, setFilterType] = useState('all');
  const [showPublish, setShowPublish] = useState(false);

  const [title, setTitle] = useState('');
  const [listingType, setListingType] = useState('textbook');
  const [priceDisplay, setPriceDisplay] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [academicIntegrityConfirmed, setAcademicIntegrityConfirmed] = useState(false);

  const [quoteListingId, setQuoteListingId] = useState<number | null>(null);
  const [deliveryMode, setDeliveryMode] = useState<'pickup' | 'local_delivery'>('pickup');
  const [quotationNote, setQuotationNote] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  if (!data) return null;

  const filtered = data.marketplaceListings.filter((item) =>
    filterType === 'all' ? true : item.listingType === filterType
  );

  const handlePublishListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/marketplace', {
        method: 'POST',
        body: JSON.stringify({
          title,
          listingType,
          priceDisplay,
          location,
          description,
          academicIntegrityConfirmed,
        }),
      });
      setTitle('');
      setPriceDisplay('');
      setLocation('');
      setDescription('');
      setAcademicIntegrityConfirmed(false);
      setShowPublish(false);
      setFeedback({ type: 'success', text: 'Listing published to OlymGate Marketplace.' });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to publish listing.',
      });
    }
  };

  const handleRequestQuote = async (e: React.FormEvent, listingId: number) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/service-orders', {
        method: 'POST',
        body: JSON.stringify({ listingId, deliveryMode, quotationNote }),
      });
      setQuoteListingId(null);
      setQuotationNote('');
      setFeedback({
        type: 'success',
        text: 'Quotation & service request recorded in your order tracker.',
      });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not submit quotation request.',
      });
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#9d8df1]/25 pb-6">
        <div>
          <p className="meta-label">Books, Notes &amp; Campus Print Studios</p>
          <h1 className="mt-3 galaxy-heading text-4xl sm:text-5xl">Educational Marketplace</h1>
          <p className="mt-2.5 text-sm font-light text-[#f0f0ff]/75 max-w-2xl">
            Discover used textbooks, senior study notes, campus bookstores, printing, binding, and
            document formatting providers. Request transparent quotations and pickup or local
            delivery schedules.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowPublish((v) => !v)}
          className="btn-orbit-solid inline-flex items-center gap-2 px-5 py-2.5 text-xs whitespace-nowrap self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{showPublish ? 'Close Form' : 'Publish Listing / Service'}</span>
        </button>
      </div>

      {/* Payments & Modular Delivery Honesty Notice */}
      <div className="notice-pane p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#9d8df1] shrink-0 mt-0.5" />
        <p className="font-mono text-xs text-[#f0f0ff]/85 leading-relaxed">
          <span className="font-bold text-[#9d8df1]">PAYMENTS &amp; DELIVERY NOTICE:</span> Online
          checkout is disabled until verified payment processing is configured. Use quotation
          requests and in-person pickup or local courier scheduling. External delivery company
          integrations are modular and will activate only after formal partnership setup.
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className={`border p-4 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-400/50 bg-emerald-950/50 text-emerald-200'
              : 'border-rose-400/50 bg-rose-950/50 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {showPublish && (
        <form onSubmit={handlePublishListing} className="galactic-card p-6 space-y-5">
          <h2 className="font-display text-2xl font-bold text-white">
            Create Marketplace or Service Provider Listing
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label htmlFor="mkt-title" className="block meta-label mb-1">
                Item or Service Title
              </label>
              <input
                id="mkt-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Organic Chemistry Textbook or Spiral Binding"
                className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor="mkt-type" className="block meta-label mb-1">
                Category
              </label>
              <select
                id="mkt-type"
                value={listingType}
                onChange={(e) => setListingType(e.target.value)}
                className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
              >
                <option value="textbook">Used Textbook / Book</option>
                <option value="senior_notes">Original Senior Study Notes</option>
                <option value="printing">Printing, Binding &amp; Formatting</option>
                <option value="bookstore">Bookstore &amp; Stationery</option>
                <option value="delivery_service">Independent Local Delivery Partner</option>
              </select>
            </div>
            <div>
              <label htmlFor="mkt-price" className="block meta-label mb-1">
                Indicative Price or Quote Basis
              </label>
              <input
                id="mkt-price"
                type="text"
                value={priceDisplay}
                onChange={(e) => setPriceDisplay(e.target.value)}
                placeholder="e.g., $20 (Pickup) or $0.10/page quote"
                className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor="mkt-location" className="block meta-label mb-1">
                Campus / Service Area
              </label>
              <input
                id="mkt-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., West Library Plaza"
                className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="mkt-desc" className="block meta-label mb-1">
              Details &amp; Turnaround
            </label>
            <textarea
              id="mkt-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Condition, edition, print specs, or turnaround schedule..."
              className="w-full p-3 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#f0f0ff]/85 cursor-pointer">
            <input
              type="checkbox"
              checked={academicIntegrityConfirmed}
              onChange={(e) => setAcademicIntegrityConfirmed(e.target.checked)}
              className="mt-0.5 accent-[#9d8df1]"
            />
            <span>
              I confirm this listing respects copyright law and academic integrity (no unauthorized
              book scans and no ghostwriting or assessed-work cheating).
            </span>
          </label>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowPublish(false)}
              className="btn-orbit px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="btn-orbit-solid px-5 py-2 text-xs">
              Publish Listing
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        {LISTING_TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilterType(t.id)}
            className={`px-3.5 py-1.5 text-xs whitespace-nowrap ${
              filterType === t.id
                ? 'btn-orbit-solid'
                : 'btn-orbit border-[#9d8df1]/40 text-[#f0f0ff]/80'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Listings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
        {filtered.map((item) => (
          <article
            key={item.id}
            className="galactic-card galactic-card-hover p-6 flex flex-col justify-between space-y-4"
          >
            <div className="space-y-2">
              <p className="meta-label">
                {item.listingType.replace(/_/g, ' ')} · {item.location}
              </p>
              <h2 className="font-display text-2xl font-extrabold text-white">{item.title}</h2>
              <p className="font-mono text-xs text-[#f0f0ff]/65">Provider: {item.sellerName}</p>
              <p className="text-sm font-light text-[#f0f0ff]/80 leading-relaxed">
                {item.description}
              </p>
              <p className="font-mono tabular-nums text-sm font-bold text-[#9d8df1] pt-1">
                {item.priceDisplay}
              </p>
            </div>

            {quoteListingId === item.id ? (
              <form
                onSubmit={(e) => handleRequestQuote(e, item.id)}
                className="space-y-3 border-t border-[#9d8df1]/25 pt-4"
              >
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('pickup')}
                    className={`py-2 border text-xs font-mono ${
                      deliveryMode === 'pickup'
                        ? 'border-[#9d8df1] bg-[#9d8df1]/20 text-white'
                        : 'border-[#9d8df1]/30 bg-[#0d0d20] text-[#f0f0ff]/65'
                    }`}
                  >
                    Self Pickup
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('local_delivery')}
                    className={`py-2 border text-xs font-mono ${
                      deliveryMode === 'local_delivery'
                        ? 'border-[#9d8df1] bg-[#9d8df1]/20 text-white'
                        : 'border-[#9d8df1]/30 bg-[#0d0d20] text-[#f0f0ff]/65'
                    }`}
                  >
                    Local Delivery
                  </button>
                </div>
                <input
                  type="text"
                  value={quotationNote}
                  onChange={(e) => setQuotationNote(e.target.value)}
                  placeholder="Page count, pickup window, or condition question..."
                  className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-xs text-white"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setQuoteListingId(null)}
                    className="btn-orbit px-3 py-2 text-xs"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-orbit-solid flex-1 py-2 text-xs">
                    Submit Quotation Request
                  </button>
                </div>
              </form>
            ) : (
              <div className="pt-4 border-t border-[#9d8df1]/25 flex items-center justify-between gap-2">
                <span className="text-xs text-[#f0f0ff]/70 flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-[#9d8df1]" />
                  <span>Pickup &amp; local quote ready</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setQuoteListingId(item.id);
                    setQuotationNote('');
                  }}
                  className="btn-orbit px-4 py-2 text-xs whitespace-nowrap"
                >
                  Request Quote / Order
                </button>
              </div>
            )}
          </article>
        ))}
      </div>

      {/* Service & Delivery Order Tracker */}
      <section className="galactic-card p-6 space-y-4">
        <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
          <Package className="w-4 h-4 text-[#9d8df1]" />
          <span>Service Quotations &amp; Delivery Orders ({data.serviceOrders.length})</span>
        </h2>
        {data.serviceOrders.length === 0 ? (
          <p className="text-sm text-[#f0f0ff]/65">
            No quotation requests submitted yet. Select any textbook, notes, or print studio above
            to start an order request.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#9d8df1]/30 text-[#9d8df1] font-mono uppercase">
                <tr>
                  <th className="py-2.5 pr-4 font-normal">Item / Service</th>
                  <th className="py-2.5 pr-4 font-normal">Fulfillment</th>
                  <th className="py-2.5 pr-4 font-normal">Notes</th>
                  <th className="py-2.5 font-normal text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#9d8df1]/20">
                {data.serviceOrders.map((ord) => (
                  <tr key={ord.id}>
                    <td className="py-3 pr-4 font-semibold text-white">{ord.listingTitle}</td>
                    <td className="py-3 pr-4 text-[#f0f0ff]/80 capitalize">
                      {ord.deliveryMode.replace(/_/g, ' ')}
                    </td>
                    <td className="py-3 pr-4 text-[#f0f0ff]/65">{ord.quotationNote || 'Standard'}</td>
                    <td className="py-3 text-right font-mono tabular-nums text-[#9d8df1]">
                      {ord.status.replace(/_/g, ' ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
