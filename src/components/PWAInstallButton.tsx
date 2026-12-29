import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#D5DDD8] dark:border-[#2A3530] bg-white dark:bg-[#181F1C] text-[#18201C] dark:text-[#ECF0ED] hover:bg-[#EEF2EF] dark:hover:bg-[#212A26] transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
          compact ? 'px-3 py-2 text-xs font-medium' : 'px-4 py-2.5 text-sm font-medium'
        }`}
      >
        <Download className="w-4 h-4 text-[#2D5A47] dark:text-[#7BB89D]" />
        <span>Installer l’application</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#D5DDD8] dark:border-[#2A3530] bg-white dark:bg-[#181F1C] text-[#49554F] dark:text-[#B5C2BB] hover:text-[#18201C] dark:hover:text-[#ECF0ED] hover:bg-[#EEF2EF] dark:hover:bg-[#212A26] transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
          compact ? 'px-3 py-2 text-xs font-medium' : 'px-4 py-2.5 text-sm font-medium'
        }`}
      >
        <Smartphone className="w-4 h-4 text-[#2D5A47] dark:text-[#7BB89D]" />
        <span>{isIOS ? 'Installer sur iPhone / iPad' : 'Installer sur appareil'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#181F1C] border border-[#E4E8E3] dark:border-[#26302B] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h3 className="text-lg font-semibold text-[#18201C] dark:text-[#ECF0ED]">
                Installer Kiroku sur votre écran d’accueil
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fermer"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#5B6660] dark:text-[#94A19A] hover:bg-[#F0F3F1] dark:hover:bg-[#222B27]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-4 space-y-3 text-sm text-[#49554F] dark:text-[#B5C2BB] leading-relaxed">
                <p>
                  1. Appuyez sur le bouton <strong>Partager</strong> dans la barre d’outils Safari.
                </p>
                <p>
                  2. Faites défiler vers le bas puis sélectionnez <strong>Sur l’écran d’accueil</strong>.
                </p>
                <p>
                  3. Validez en appuyant sur <strong>Ajouter</strong> en haut à droite.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-[#49554F] dark:text-[#B5C2BB] leading-relaxed">
                <p>
                  Ouvrez Kiroku dans un onglet navigateur principal (Chrome, Edge ou Safari), puis cliquez sur l’icône{' '}
                  <strong>Installer l’application</strong> dans la barre d’adresse ou dans le menu du navigateur.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[44px] rounded-xl bg-[#2D5A47] hover:bg-[#234738] text-white text-sm font-medium transition-colors"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
};
