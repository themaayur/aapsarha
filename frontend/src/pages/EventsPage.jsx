import { useEffect, useRef, useState } from 'react';
import { Calendar, MapPin, Phone, CheckCircle2, ArrowDown } from 'lucide-react';
import { api, sanitizePhoneInput } from '../lib/api';
import { usePageMeta } from '../lib/usePageMeta';
import DEFAULT_EVENTS from '../../public/data/events.json';

export default function EventsPage() {
  usePageMeta({
    title: 'Pop-Up Events & Exhibitions · Aapsarha',
    description:
      'Visit Aapsarha Jewelry pop-up stalls and corporate flea markets across Pune, or invite us to your venue.'
  });
  const [events, setEvents] = useState(import.meta.env.MODE === 'test' ? [] : DEFAULT_EVENTS);
  const [showStickyInvite, setShowStickyInvite] = useState(true);
  const inviteRef = useRef(null);
  const [form, setForm] = useState({
    organizerName: '',
    phone: '',
    contactEmail: '',
    organization: '',
    venueCity: '',
    eventType: 'Corporate Flea',
    preferredDate: '',
    message: ''
  });
  const [status, setStatus] = useState({ loading: false, error: '', success: '' });

  useEffect(() => {
    let active = true;
    api
      .getEvents()
      .then((d) => {
        if (active && Array.isArray(d?.events) && d.events.length > 0) {
          setEvents(d.events);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const el = inviteRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowStickyInvite(!entry.isIntersecting);
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scrollToInvite = () => {
    inviteRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus({ loading: true, error: '', success: '' });
    try {
      const res = await api.submitEventInquiry(form);
      setStatus({ loading: false, error: '', success: res.message });
      setForm({
        organizerName: '',
        phone: '',
        contactEmail: '',
        organization: '',
        venueCity: '',
        eventType: 'Corporate Flea',
        preferredDate: '',
        message: ''
      });
    } catch (err) {
      setStatus({ loading: false, error: err.message || 'Submission failed', success: '' });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
      <div className="max-w-2xl space-y-2">
        <span className="text-[11px] font-bold text-[#C5A87E] uppercase tracking-[0.2em]">
          Aapsarha Pop-Ups
        </span>
        <h1 className="font-serif-luxury text-3xl sm:text-4xl text-[#111111]">
          Flea Markets & Corporate Exhibitions
        </h1>
        <p className="text-sm text-[#6B6560]">
          Explore our completed Pune pop-up events or invite Aapsarha to set up an exclusive anti-tarnish jewelry booth at your campus, office park, or society.
        </p>
      </div>

      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {events.map((evt) => (
          <article key={evt.id} className="bg-white p-6 rounded-xl border border-[#E8E3D8] space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-[#F8F6F0] border border-[#E8E3D8] text-[#A68758] shrink-0 whitespace-nowrap">
                {evt.code} · Completed
              </span>
              <span className="text-xs text-[#6B6560] min-w-0 truncate text-right" title={evt.title}>
                {evt.title}
              </span>
            </div>
            <h2 className="font-bold text-base text-[#111111] flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#C5A87E] shrink-0 mt-0.5" />
              <span>{evt.venue}</span>
            </h2>
            <p className="text-xs text-[#6B6560] leading-relaxed">{evt.highlights}</p>
            <div className="pt-2 border-t border-[#F8F6F0] flex items-center justify-between text-[11px] text-[#6B6560]">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> {evt.date}
              </span>
              <span className="flex items-center gap-1">
                <Phone className="w-3.5 h-3.5" /> {evt.contact}
              </span>
            </div>
          </article>
        ))}
      </section>

      <section id="invite" ref={inviteRef} className="scroll-mt-24 bg-white rounded-2xl border border-[#E8E3D8] p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-3">
          <span className="text-[11px] font-bold text-[#C5A87E] uppercase tracking-widest">
            Host Aapsarha
          </span>
          <h2 className="font-serif-luxury text-3xl text-[#111111]">
            Invite Us to Your Event
          </h2>
          <p className="text-xs sm:text-sm text-[#6B6560] leading-relaxed">
            Want an Aapsarha pop-up stall at your corporate IT park, residential society festival, or college fest? Share your event details and our Pune team will block the dates.
          </p>
          <p className="text-xs font-semibold text-[#111111] pt-2">
            Direct Contact: +91 9373207697
          </p>
        </div>

        <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-4 text-xs">
          {status.error && (
            <div className="p-3 rounded bg-red-50 border border-red-200 text-red-700">
              {status.error}
            </div>
          )}
          {status.success && (
            <div className="p-3 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{status.success}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1">
              <span className="font-semibold">Your Name *</span>
              <input
                required
                value={form.organizerName}
                onChange={(e) => setForm({ ...form, organizerName: e.target.value })}
                placeholder="Your full name"
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Phone Number *</span>
              <input
                required
                type="tel"
                inputMode="numeric"
                maxLength={10}
                pattern="[0-9]{10}"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })}
                placeholder="10-digit mobile number"
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Venue / Area & City *</span>
              <input
                required
                value={form.venueCity}
                onChange={(e) => setForm({ ...form, venueCity: e.target.value })}
                placeholder="e.g. Magarpatta IT Park, Pune"
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Event Type</span>
              <select
                value={form.eventType}
                onChange={(e) => setForm({ ...form, eventType: e.target.value })}
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111] bg-white"
              >
                <option value="Corporate Flea">Corporate Flea</option>
                <option value="Residential Society Exhibition">Residential Society Exhibition</option>
                <option value="College Festival">College Festival</option>
                <option value="Private / Wedding Pop-Up">Private / Wedding Pop-Up</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Preferred Date</span>
              <input
                type="text"
                value={form.preferredDate}
                onChange={(e) => setForm({ ...form, preferredDate: e.target.value })}
                placeholder="e.g. 15 Dec 2026"
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Email (Optional)</span>
              <input
                type="email"
                value={form.contactEmail}
                onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold">Additional Notes</span>
              <textarea
                rows={3}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                placeholder="Expected footfall, stall requirements, timings..."
                className="w-full px-3 py-2.5 border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={status.loading}
            className="px-7 py-3 bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] rounded text-xs font-bold uppercase tracking-widest transition-colors disabled:opacity-50"
          >
            {status.loading ? 'Sending...' : 'Send Event Invitation'}
          </button>
        </form>
      </section>

      {showStickyInvite && (
        <button
          type="button"
          onClick={scrollToInvite}
          className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] active:scale-95 shadow-xl border border-[#C5A87E]/50 text-xs font-bold uppercase tracking-wider transition-all"
        >
          <span>Invite Us</span>
          <ArrowDown className="w-3.5 h-3.5 text-[#C5A87E]" />
        </button>
      )}
    </div>
  );
}
