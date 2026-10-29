import React, { useState, useEffect } from 'react';
import { UserPlus, QrCode, Users, Sparkles, CheckCircle2, Trash2 } from 'lucide-react';
import type { Participant } from '../../types';
import { ParticipantAvatar } from '../brand/BrandLogo';

interface ParticipantManagerSectionProps {
  onShowQRCode: (participant: Participant, mobileUrl: string, qrCodeBase64: string) => void;
}

export const ParticipantManagerSection: React.FC<ParticipantManagerSectionProps> = ({
  onShowQRCode,
}) => {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [name, setName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fetchParticipants = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/admin/participants');
      if (res.ok) {
        const data = await res.json();
        setParticipants(data);
      }
    } catch (err) {
      console.error('Erro ao listar participantes:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchParticipants();
  }, []);

  const handleCreateParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsCreating(true);
    setSuccessMessage(null);
    try {
      const res = await fetch('/api/admin/participants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          session_id: `sess_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setName('');
        setSuccessMessage(`Participante ${data.name} cadastrado com sucesso!`);
        fetchParticipants();

        // Automatically open the QR Code modal for the newly registered participant
        onShowQRCode(data, data.mobile_url, data.qr_code_base64);
      }
    } catch (err) {
      console.error('Erro ao criar participante:', err);
    } finally {
      setIsCreating(false);
    }
  };

  // Helper to re-generate/view QR Code for an existing participant
  const handleViewExistingQR = async (p: Participant) => {
    try {
      const res = await fetch(`/api/admin/participants/${p.id}/qrcode`);
      if (res.ok) {
        const data = await res.json();
        onShowQRCode(p, data.mobile_url, data.qr_code_base64);
        return;
      }
    } catch (err) {
      console.error('Erro ao obter QR Code do participante:', err);
    }

    const token = p.token || p.session_id;
    const mobileUrl = `${window.location.origin}/mobile?token=${token}`;
    onShowQRCode(
      p,
      mobileUrl,
      `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y="50" font-size="12">QR:${p.name}</text></svg>`
    );
  };

  const handleDeleteParticipant = async (p: Participant) => {
    if (!confirm(`Deseja realmente excluir o participante "${p.name}"?`)) return;

    try {
      const res = await fetch(`/api/admin/participants/${p.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setSuccessMessage(`Participante "${p.name}" excluído com sucesso.`);
        setParticipants((prev) => prev.filter((item) => item.id !== p.id));
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.detail || 'Erro ao excluir participante.');
      }
    } catch (err) {
      console.error('Erro ao excluir participante:', err);
      alert('Erro de conexão ao excluir participante.');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Register Form */}
      <div className="p-6 rounded-3xl bg-brand-surface border border-brand-purple/30 shadow-xl">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2.5 rounded-xl bg-brand-surface-light text-brand-yellow">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-black text-white">Cadastrar Novo Participante</h3>
            <p className="text-xs text-brand-muted">
              Gera um token único e o QR Code de acesso mobile instantaneamente.
            </p>
          </div>
        </div>

        {successMessage && (
          <div className="mb-4 p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        <form onSubmit={handleCreateParticipant} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder="Nome do participante (ex: Carlos, Mariana, João)..."
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="flex-1 px-4 py-3.5 rounded-2xl bg-brand-bg-deep border border-brand-purple/40 text-white placeholder-brand-muted/50 text-sm focus:outline-none focus:border-brand-yellow"
          />

          <button
            type="submit"
            disabled={isCreating || !name.trim()}
            className="py-3.5 px-6 rounded-2xl bg-gradient-to-r from-brand-yellow to-brand-orange hover:from-yellow-400 hover:to-orange-500 disabled:opacity-40 text-brand-bg-deep font-black text-xs shadow-lg shadow-brand-yellow/30 flex items-center justify-center gap-2 transition-transform active:scale-95 cursor-pointer shrink-0"
          >
            {isCreating ? (
              <Sparkles className="w-4 h-4 animate-spin text-brand-bg-deep" />
            ) : (
              <QrCode className="w-4 h-4" />
            )}
            <span>Gerar QR Code de Acesso</span>
          </button>
        </form>
      </div>

      {/* 2. Registered Participants List */}
      <div className="p-6 rounded-3xl bg-brand-surface border border-brand-purple/30 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-brand-yellow" />
            <h3 className="text-lg font-black text-white">Participantes na Sessão</h3>
          </div>
          <span className="text-xs text-brand-muted font-bold">
            {participants.length} {participants.length === 1 ? 'cadastrado' : 'cadastrados'}
          </span>
        </div>

        {isLoading ? (
          <div className="py-8 text-center text-brand-muted text-sm">Carregando lista...</div>
        ) : participants.length === 0 ? (
          <div className="py-8 text-center text-brand-muted text-sm">
            Nenhum participante cadastrado ainda. Use o formulário acima para adicionar o primeiro.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {participants.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-2xl bg-brand-surface-light border border-brand-purple/30 flex items-center justify-between gap-3 shadow-md"
              >
                <div className="flex items-center gap-3 overflow-hidden">
                  <ParticipantAvatar name={p.name} size="sm" />
                  <div className="truncate">
                    <div className="font-black text-white text-sm truncate">{p.name}</div>
                    <div className="text-[10px] text-brand-muted font-mono truncate mt-0.5">
                      Token: {p.token || p.session_id}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => handleViewExistingQR(p)}
                    className="p-2.5 rounded-xl bg-brand-surface hover:bg-brand-surface-light text-brand-yellow border border-brand-purple/40 hover:border-brand-yellow/60 transition-colors cursor-pointer"
                    title="Ver QR Code"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteParticipant(p)}
                    className="p-2.5 rounded-xl bg-brand-surface hover:bg-red-500/10 text-brand-muted hover:text-red-400 border border-brand-purple/40 hover:border-red-500/40 transition-colors cursor-pointer"
                    title="Excluir participante"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

