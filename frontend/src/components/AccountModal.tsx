import { FormEvent, useEffect, useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import type { UserProfile } from '../types';

interface AccountModalProps {
  open: boolean;
  user: UserProfile | null;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: {
    current_password: string;
    name?: string;
    email?: string;
    new_password?: string;
  }) => Promise<void>;
}

export default function AccountModal({
  open,
  user,
  saving,
  onClose,
  onSave,
}: AccountModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!open || !user) return;
    setName(user.name);
    setEmail(user.email);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setLocalError('');
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saving, onClose]);

  if (!open || !user) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError('');

    if (!currentPassword) {
      setLocalError('Informe sua senha atual para confirmar as alterações.');
      return;
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setLocalError('O nome deve ter pelo menos 2 caracteres.');
      return;
    }

    if (newPassword) {
      if (newPassword.length < 8) {
        setLocalError('A nova senha deve ter pelo menos 8 caracteres.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setLocalError('A confirmação da nova senha não confere.');
        return;
      }
    }

    const payload: {
      current_password: string;
      name?: string;
      email?: string;
      new_password?: string;
    } = { current_password: currentPassword };

    if (trimmedName !== user?.name) payload.name = trimmedName;
    if (trimmedEmail !== user?.email.toLowerCase()) payload.email = trimmedEmail;
    if (newPassword) payload.new_password = newPassword;

    if (!payload.name && !payload.email && !payload.new_password) {
      setLocalError('Nenhuma alteração foi informada.');
      return;
    }

    try {
      await onSave(payload);
    } catch (err: any) {
      setLocalError(err?.message || 'Não foi possível atualizar os dados da conta.');
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="modal modal-sm">
        <div className="modal-head">
          <div>
            <h2 id="account-modal-title">
              <KeyRound size={18} /> Credenciais de acesso
            </h2>
            <p>Altere seu nome, e-mail de login ou senha da conta atual.</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Fechar janela"
            onClick={onClose}
            disabled={saving}
          >
            <X size={18} />
          </button>
        </div>

        <form className="modal-form" onSubmit={handleSubmit}>
          {localError && <div className="error">{localError}</div>}

          <div className="formgrid">
            <label className="span-2">
              Nome de exibição
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
              />
            </label>
            <label className="span-2">
              E-mail de acesso
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <label className="span-2">
              Senha atual *
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Necessária para validar a alteração"
                autoComplete="current-password"
                required
              />
            </label>
            <label>
              Nova senha (opcional)
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                autoComplete="new-password"
              />
            </label>
            <label>
              Confirmar nova senha
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repita a nova senha"
                autoComplete="new-password"
              />
            </label>
          </div>

          <div className="modal-foot">
            <button type="button" className="outline" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="primary" disabled={saving}>
              {saving ? 'Salvando...' : 'Atualizar acesso'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
