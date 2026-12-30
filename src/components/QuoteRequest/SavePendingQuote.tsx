import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { saveContractorQuote } from '../../services/contractorQuoteService';
import { getPendingQuote, setPendingQuote } from '../../utils/pendingQuote';

/** Quem confirma o email chega à página inicial: guarda a proposta e mostra-lhe onde ficou. */
export default function SavePendingQuote() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const userId = user?.id;
  const isOnRequest = pathname.startsWith('/pedido/');

  useEffect(() => {
    const token = getPendingQuote();
    if (!userId || !token || isOnRequest) return;
    saveContractorQuote(token).then(status => {
      setPendingQuote(null);
      if (status === 'saved') navigate('/propostas-enviadas');
    }).catch(() => {});
  }, [userId, isOnRequest, navigate]);

  return null;
}
