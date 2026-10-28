import { useState, useEffect, useCallback } from 'react';
import type { Participant } from '../types';

export interface UseMobileAuthReturn {
  token: string | null;
  participant: Participant | null;
  isLoading: boolean;
  error: string | null;
  loginWithToken: (tokenString: string) => Promise<boolean>;
  logout: () => void;
}

const STORAGE_KEY = 'karaokeijo_participant_token';

export function useMobileAuth(): UseMobileAuthReturn {
  const [token, setToken] = useState<string | null>(null);
  const [participant, setParticipant] = useState<Participant | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const validateToken = useCallback(async (tokenToVerify: string): Promise<boolean> => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/mobile/me', {
        headers: {
          'X-Participant-Token': tokenToVerify.trim(),
        },
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const message = errorData.detail || 'Token inválido ou expirado.';
        setError(message);
        setParticipant(null);
        setToken(null);
        localStorage.removeItem(STORAGE_KEY);
        setIsLoading(false);
        return false;
      }

      const data: Participant = await res.json();
      setParticipant(data);
      setToken(tokenToVerify.trim());
      localStorage.setItem(STORAGE_KEY, tokenToVerify.trim());
      setIsLoading(false);
      return true;
    } catch (err: any) {
      setError('Erro de conexão ao validar sessão. Verifique sua rede.');
      setIsLoading(false);
      return false;
    }
  }, []);

  // Check query parameter ?token=XYZ first, fallback to localStorage
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const queryToken = searchParams.get('token');
    const storedToken = localStorage.getItem(STORAGE_KEY);

    const tokenToUse = queryToken || storedToken;

    if (tokenToUse) {
      validateToken(tokenToUse);
    } else {
      setIsLoading(false);
    }
  }, [validateToken]);

  const loginWithToken = async (newToken: string): Promise<boolean> => {
    return await validateToken(newToken);
  };

  const logout = () => {
    localStorage.removeItem(STORAGE_KEY);
    setToken(null);
    setParticipant(null);
    setError(null);
  };

  return {
    token,
    participant,
    isLoading,
    error,
    loginWithToken,
    logout,
  };
}
