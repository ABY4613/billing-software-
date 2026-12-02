'use client';

import React from 'react';
import Link from 'next/link';
import { SlidersHorizontal, Wrench } from 'lucide-react';

export function QuickAddServices({ services, onSelectService }) {
  return (
    <div className="no-print bg-slate-900 rounded-2xl p-4 mb-5 shadow-xl border border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-400 flex items-center gap-2">
          <Wrench className="w-4 h-4 text-red-500 shrink-0" />
          <span>Honda Tech Quick-Add Works &amp; Scooter Spares (1-Click Add)</span>
        </h2>

        <Link
          href="/admin?tab=services"
          className="text-xs font-bold text-slate-300 bg-slate-950 hover:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-700 flex items-center gap-1.5 transition"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
          <span>Manage Services in Backend</span>
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {services.map((service) => (
          <button
            key={service.id}
            type="button"
            onClick={() => onSelectService(service)}
            className="group text-xs sm:text-sm bg-slate-950 hover:bg-amber-500 hover:text-slate-950 text-slate-200 font-bold px-3.5 py-2 rounded-xl border border-slate-800 hover:border-amber-400 transition flex items-center gap-1.5 cursor-pointer"
          >
            <span className="text-amber-400 group-hover:text-slate-950">+</span>
            <span>{service.name}</span>
            <span className="text-[11px] opacity-75 font-semibold">(₹{service.rate})</span>
          </button>
        ))}
      </div>
    </div>
  );
}
