'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { formatINR } from '../../utils/formatters.js';

export function AdminServicesTab({ onNotify }) {
  const [services, setServices] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [serviceForm, setServiceForm] = useState(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const fetchServices = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set('q', search);
      if (categoryFilter !== 'all') params.set('categoryId', categoryFilter);
      const res = await fetch(`/api/admin/services?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) {
        setServices(data.services || []);
        setCategories(data.categories || []);
      } else {
        onNotify(data.error || 'Failed to load services.', 'error');
      }
    } catch {
      onNotify('Network error loading services.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, onNotify]);

  useEffect(() => {
    fetchServices();
  }, [fetchServices]);

  const handleSaveService = async (e) => {
    e.preventDefault();
    if (!serviceForm) return;
    const isEdit = Boolean(serviceForm.id);
    const url = isEdit ? `/api/admin/services/${serviceForm.id}` : '/api/admin/services';
    const res = await fetch(url, {
      method: isEdit ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: serviceForm.name,
        defaultPrice: Number(serviceForm.defaultPrice),
        categoryId: serviceForm.categoryId ? Number(serviceForm.categoryId) : null,
        isActive: serviceForm.isActive,
        sortOrder: Number(serviceForm.sortOrder || 0),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onNotify(data.error || 'Failed to save service.', 'error');
      return;
    }
    setServiceForm(null);
    onNotify(isEdit ? 'Service updated.' : 'Service added.', 'success');
    fetchServices();
  };

  const handleToggleActive = async (svc) => {
    const res = await fetch(`/api/admin/services/${svc.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: svc.name,
        defaultPrice: Number(svc.default_price),
        categoryId: svc.category_id,
        isActive: !svc.is_active,
        sortOrder: svc.sort_order,
      }),
    });
    if (res.ok) {
      onNotify(
        `${svc.name} ${!svc.is_active ? 'activated' : 'deactivated'} on billing page.`,
        'success'
      );
      fetchServices();
    }
  };

  const handleDeleteService = async (id) => {
    const res = await fetch(`/api/admin/services/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setConfirmDeleteId(null);
      onNotify('Service deleted (historical invoice snapshots remain intact).', 'success');
      fetchServices();
    }
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    const res = await fetch('/api/admin/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newCategoryName.trim(), sortOrder: categories.length + 1 }),
    });
    const data = await res.json();
    if (res.ok) {
      setNewCategoryName('');
      onNotify(`Added category "${data.category.name}".`, 'success');
      fetchServices();
    } else {
      onNotify(data.error || 'Failed to add category.', 'error');
    }
  };

  const handleDeleteCategory = async (catId) => {
    const res = await fetch(`/api/admin/categories/${catId}`, { method: 'DELETE' });
    if (res.ok) {
      onNotify('Category deleted.', 'success');
      fetchServices();
    }
  };

  return (
    <div className="space-y-4">
      {/* Search & Controls */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search services..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs sm:text-sm text-white"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs sm:text-sm text-amber-300 font-bold"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <a
            href="/api/admin/services?format=csv"
            className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </a>
          <button
            type="button"
            onClick={() =>
              setServiceForm({
                name: '',
                defaultPrice: '',
                categoryId: categories[0]?.id || '',
                isActive: true,
                sortOrder: services.length + 1,
              })
            }
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Service</span>
          </button>
        </div>
      </div>

      {/* Category Management Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
        <div className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
          Service Categories
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => (
            <span
              key={cat.id}
              className="inline-flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-200"
            >
              <span>{cat.name}</span>
              <button
                type="button"
                onClick={() => handleDeleteCategory(cat.id)}
                className="text-slate-500 hover:text-red-400 cursor-pointer"
                title="Delete category"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          <form onSubmit={handleAddCategory} className="inline-flex items-center gap-1.5">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New category..."
              className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1 text-xs text-white"
            />
            <button
              type="submit"
              className="px-3 py-1 rounded-xl bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-amber-400 text-xs font-bold cursor-pointer"
            >
              + Add
            </button>
          </form>
        </div>
      </div>

      {/* Services Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-950 text-amber-400 uppercase text-[11px] border-b border-slate-800">
                <th className="py-3 px-3">Order</th>
                <th className="py-3 px-3">Service / Spare Name</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-3 text-right">Default Price</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Loading services...
                  </td>
                </tr>
              ) : services.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No services found.
                  </td>
                </tr>
              ) : (
                services.map((svc) => (
                  <tr key={svc.id} className="hover:bg-slate-800/40">
                    <td className="py-3 px-3 text-slate-400 font-bold">{svc.sort_order}</td>
                    <td className="py-3 px-3 font-bold text-white">{svc.name}</td>
                    <td className="py-3 px-3 text-slate-300">{svc.category_name || '-'}</td>
                    <td className="py-3 px-3 text-right font-black text-amber-400">
                      ₹{formatINR(svc.default_price)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(svc)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                          svc.is_active
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {svc.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setServiceForm({
                              id: svc.id,
                              name: svc.name,
                              defaultPrice: String(svc.default_price),
                              categoryId: svc.category_id ? String(svc.category_id) : '',
                              isActive: svc.is_active,
                              sortOrder: svc.sort_order,
                            })
                          }
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-400 cursor-pointer"
                          title="Edit Service"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === svc.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteService(svc.id)}
                            className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(svc.id)}
                            className="p-1.5 rounded-lg bg-red-950/60 hover:bg-red-600 text-red-400 hover:text-white cursor-pointer"
                            title="Delete Service"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Service Modal */}
      {serviceForm && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSaveService}
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h3 className="text-base font-extrabold text-white">
                {serviceForm.id ? 'Edit Service' : 'Add Service'}
              </h3>
              <button
                type="button"
                onClick={() => setServiceForm(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Service Name *</label>
              <input
                type="text"
                required
                value={serviceForm.name}
                onChange={(e) => setServiceForm((s) => ({ ...s, name: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Default Price (₹) *
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="any"
                  value={serviceForm.defaultPrice}
                  onChange={(e) =>
                    setServiceForm((s) => ({ ...s, defaultPrice: e.target.value }))
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-amber-400"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Sort Order</label>
                <input
                  type="number"
                  value={serviceForm.sortOrder}
                  onChange={(e) =>
                    setServiceForm((s) => ({ ...s, sortOrder: e.target.value }))
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Category</label>
              <select
                value={serviceForm.categoryId}
                onChange={(e) => setServiceForm((s) => ({ ...s, categoryId: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white"
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={serviceForm.isActive}
                onChange={(e) => setServiceForm((s) => ({ ...s, isActive: e.target.checked }))}
                className="w-4 h-4 accent-amber-500"
              />
              <span>Show in Quick-Add section on main billing page</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setServiceForm(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                Save Service
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
