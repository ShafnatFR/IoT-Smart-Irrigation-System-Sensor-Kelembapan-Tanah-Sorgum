import React from 'react';
import { X, Send, Copy, Check } from 'lucide-react';

interface WhatsAppPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  phoneNumber: string;
  messageText: string;
}

export const WhatsAppPreviewModal: React.FC<WhatsAppPreviewModalProps> = ({
  isOpen,
  onClose,
  phoneNumber,
  messageText,
}) => {
  const [copied, setCopied] = React.useState(false);

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(messageText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleOpenWhatsApp = () => {
    const cleanNumber = phoneNumber.replace(/[^0-9]/g, '');
    const url = `https://wa.me/${cleanNumber}?text=${encodeURIComponent(messageText)}`;
    window.open(url, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-white dark:bg-[#1e2220] rounded-2xl border border-[#e0e0e0] dark:border-[#2c332e] overflow-hidden shadow-2xl">
        {/* Header WhatsApp theme */}
        <div className="bg-[#075e54] text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center font-bold text-xs">
              WA
            </div>
            <div>
              <h3 className="font-bold text-[14px]">Pratinjau Notifikasi WhatsApp</h3>
              <p className="text-[11px] text-green-100">{phoneNumber}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup Pratinjau WhatsApp"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4 text-white" />
          </button>
        </div>

        {/* WhatsApp Chat Simulation */}
        <div className="p-4 bg-[#efeae2] dark:bg-[#111b21] space-y-3">
          <div className="max-w-[85%] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg p-3 text-xs shadow-xs space-y-1 relative">
            <p className="font-mono whitespace-pre-wrap leading-relaxed text-[11.5px]">
              {messageText}
            </p>
            <div className="text-[9px] text-[#667781] dark:text-[#8696a0] text-right mt-1">
              Baru saja • ✓✓
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="p-4 bg-white dark:bg-[#1e2220] border-t border-[#e0e0e0] dark:border-[#2c332e] space-y-2">
          <button
            onClick={handleOpenWhatsApp}
            className="w-full h-11 rounded-xl bg-[#25d366] hover:bg-[#20ba59] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors"
          >
            <Send className="w-4 h-4" />
            Kirim via WhatsApp (wa.me)
          </button>

          <button
            onClick={handleCopy}
            className="w-full h-10 rounded-xl bg-[#f2f4f2] dark:bg-[#252a27] text-[#1a1c1e] dark:text-[#eff1ef] hover:bg-[#e4e7e4] font-medium text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Teks Berhasil Disalin!' : 'Salin Format Pesan'}
          </button>
        </div>
      </div>
    </div>
  );
};
