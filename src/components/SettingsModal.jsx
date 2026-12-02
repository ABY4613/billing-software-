import React, { useEffect, useState } from 'react';
import { Plus, RotateCcw, Save, Settings, Trash2, Upload, X } from 'lucide-react';
import { DEFAULT_SERVICES, DEFAULT_WORKSHOP_SETTINGS } from '../constants/defaults.js';
import { HondaTechLogo } from './HondaTechLogo.jsx';

export function SettingsModal({
  isOpen,
  initialTab = 'workshop',
  settings,
  services,
  onSaveSettings,
  onSaveServices,
  onClose,
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [draftSettings, setDraftSettings] = useState(settings);
  const [draftServices, setDraftServices] = useState(services);
  const [newSvcName, setNewSvcName] = useState('');
  const [newSvcRate, setNewSvcRate] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setDraftSettings({ ...settings });
      setDraftServices(services.map((s) => ({ ...s })));
      setNewSvcName('');
      setNewSvcRate('');
      setErrorMsg('');
    }
  }, [isOpen, initialTab, settings, services]);

  if (!isOpen) return null;

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setErrorMsg('Logo image must be under 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result;
      if (typeof dataUrl === 'string') {
        setDraftSettings((prev) => ({ ...prev, customLogoData: dataUrl }));
        setErrorMsg('');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAddPresetRow = () => {
    const name = newSvcName.trim();
    const rate = Number(newSvcRate);
    if (!name) {
      setErrorMsg('Enter a service name before adding.');
      return;
    }
    if (!Number.isFinite(rate) || rate < 0) {
      setErrorMsg('Enter a valid price (0 or higher).');
      return;
    }
    setDraftServices((prev) => [
      ...prev,
      { id: `svc-${Date.now()}`, name, rate },
    ]);
    setNewSvcName('');
    setNewSvcRate('');
    setErrorMsg('');
  };

  const handleSaveAll = (e) => {
    e.preventDefault();
    if (!draftSettings.shopName.trim()) {
      setErrorMsg('Workshop name cannot be empty.');
      setActiveTab('workshop');
      return;
    }
    const nextNum = Number(draftSettings.nextInvoiceNumber);
    if (!Number.isFinite(nextNum) || nextNum < 1) {
      setErrorMsg('Starting/next invoice number must be at least 1.');
      setActiveTab('workshop');
      return;
    }

    const validServices = draftServices
      .filter((s) => s.name.trim() !== '')
      .map((s) => ({
        ...s,
        name: s.name.trim(),
        rate: Math.max(0, Number(s.rate) || 0),
      }));

    if (validServices.length === 0) {
      setErrorMsg('Keep at least one quick-add service preset.');
      setActiveTab('services');
      return;
    }

    onSaveSettings({
      ...draftSettings,
      nextInvoiceNumber: Math.floor(nextNum),
    });
    onSaveServices(validServices);
    onClose();
  };

  return (
    <div className="no-print fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
      <form
        onSubmit={handleSaveAll}
        className="bg-slate-900 rounded-2xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl border border-slate-700 max-h-[90vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
          <div className="flex items-center gap-2.5">
            <Settings className="w-5 h-5 text-amber-400" />
            <h3 className="text-base sm:text-lg font-extrabold text-white">Workshop Settings</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label="Close settings modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex gap-2 mb-4 bg-slate-950 p-1 rounded-xl border border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('workshop')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition ${
              activeTab === 'workshop'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Business Info &amp; Invoice
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('services')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition ${
              activeTab === 'services'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Quick-Add Services ({draftServices.length})
          </button>
        </div>

        {errorMsg && (
          <div className="mb-3 px-3 py-2 rounded-xl bg-red-950/60 border border-red-700/60 text-red-200 text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        {/* Body */}
        <div className="overflow-y-auto flex-1 pr-1 space-y-4">
          {activeTab === 'workshop' ? (
            <>
              {/* Logo Preview & Upload */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row items-center gap-4">
                <HondaTechLogo
                  customLogoData={draftSettings.customLogoData}
                  shopName={draftSettings.shopName}
                  interactive={false}
                />
                <div className="flex-1 text-center sm:text-left space-y-2">
                  <div className="text-xs font-bold uppercase text-amber-400">Workshop Logo</div>
                  <p className="text-xs text-slate-400">
                    Uses the HONDA TECH vintage scooter crest by default, or upload your own logo image.
                  </p>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-amber-400" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleLogoUpload}
                      />
                    </label>
                    {draftSettings.customLogoData && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftSettings((prev) => ({ ...prev, customLogoData: '' }))
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Default Crest</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Workshop Name
                  </label>
                  <input
                    type="text"
                    value={draftSettings.shopName}
                    onChange={(e) =>
                      setDraftSettings((p) => ({ ...p, shopName: e.target.value }))
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Workshop Subtitle
                  </label>
                  <input
                    type="text"
                    value={draftSettings.shopSubtitle}
                    onChange={(e) =>
                      setDraftSettings((p) => ({ ...p, shopSubtitle: e.target.value }))
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Workshop Address
                  </label>
                  <input
                    type="text"
                    value={draftSettings.shopAddress}
                    onChange={(e) =>
                      setDraftSettings((p) => ({ ...p, shopAddress: e.target.value }))
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-semibold text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Workshop Mobile Number
                  </label>
                  <input
                    type="text"
                    value={draftSettings.shopPhone}
                    onChange={(e) =>
                      setDraftSettings((p) => ({ ...p, shopPhone: e.target.value }))
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Header Badge Text
                  </label>
                  <input
                    type="text"
                    value={draftSettings.badgeText}
                    onChange={(e) =>
                      setDraftSettings((p) => ({ ...p, badgeText: e.target.value }))
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-semibold text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Invoice Prefix
                  </label>
                  <input
                    type="text"
                    value={draftSettings.invoicePrefix}
                    onChange={(e) =>
                      setDraftSettings((p) => ({ ...p, invoicePrefix: e.target.value }))
                    }
                    placeholder="HT-"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-amber-400 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Next / Starting Invoice Number
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={draftSettings.nextInvoiceNumber}
                    onChange={(e) =>
                      setDraftSettings((p) => ({ ...p, nextInvoiceNumber: e.target.value }))
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold text-amber-400 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setDraftSettings({
                      ...DEFAULT_WORKSHOP_SETTINGS,
                      customLogoData: '',
                    })
                  }
                  className="text-xs font-semibold text-slate-400 hover:text-amber-400 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Default HONDA TECH Info</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Add New Quick-Add Service */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newSvcName}
                  onChange={(e) => setNewSvcName(e.target.value)}
                  placeholder="New service / spare name"
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm font-semibold text-white focus:outline-none focus:border-amber-500"
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={newSvcRate}
                  onChange={(e) => setNewSvcRate(e.target.value)}
                  placeholder="Rate (₹)"
                  className="w-full sm:w-28 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm font-bold text-amber-400 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={handleAddPresetRow}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </button>
              </div>

              {/* Editable Services List */}
              <div className="space-y-2">
                {draftServices.map((svc, idx) => (
                  <div
                    key={svc.id}
                    className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl p-2"
                  >
                    <span className="text-xs font-bold text-slate-500 w-6 text-center">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={svc.name}
                      onChange={(e) =>
                        setDraftServices((prev) =>
                          prev.map((item) =>
                            item.id === svc.id ? { ...item, name: e.target.value } : item
                          )
                        )
                      }
                      className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-semibold text-white focus:outline-none focus:border-amber-500"
                    />
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={svc.rate}
                      onChange={(e) =>
                        setDraftServices((prev) =>
                          prev.map((item) =>
                            item.id === svc.id ? { ...item, rate: e.target.value } : item
                          )
                        )
                      }
                      className="w-24 text-right bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-bold text-amber-400 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraftServices((prev) => prev.filter((item) => item.id !== svc.id))
                      }
                      className="p-2 rounded-lg bg-red-950/60 hover:bg-red-600 text-red-400 hover:text-white cursor-pointer transition"
                      title="Delete service preset"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setDraftServices(DEFAULT_SERVICES.map((s) => ({ ...s })))}
                  className="text-xs font-semibold text-slate-400 hover:text-amber-400 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Initial 15 Services</span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-slate-800 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-sm cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="py-2.5 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save Settings</span>
          </button>
        </div>
      </form>
    </div>
  );
}
