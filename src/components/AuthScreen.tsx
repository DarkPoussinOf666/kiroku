import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PWAInstallButton } from './PWAInstallButton';
import readingNookImg from '../assets/images/sanctuary_reading_nook_1794598772972.jpg';

export const AuthScreen: React.FC = () => {
  const { signInWithGoogle, authError } = useAuth();
  const [signingIn, setSigningIn] = useState(false);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8F6] dark:bg-[#111614] text-[#18201C] dark:text-[#ECF0ED] flex flex-col">
      {/* Top Bar Contract: 3 clean zones */}
      <header className="w-full max-w-7xl mx-auto flex items-center justify-between gap-8 px-6 py-5 border-b border-[#E4E8E3] dark:border-[#222B27]">
        <span className="font-serif text-xl font-semibold tracking-tight whitespace-nowrap shrink-0">
          Kiroku
        </span>

        <nav className="hidden md:flex items-center gap-7 text-sm text-[#5B6660] dark:text-[#94A19A]">
          <a href="#apercu" className="hover:text-[#18201C] dark:hover:text-[#ECF0ED] transition-colors whitespace-nowrap shrink-0">
            Livres
          </a>
          <a href="#apercu" className="hover:text-[#18201C] dark:hover:text-[#ECF0ED] transition-colors whitespace-nowrap shrink-0">
            Séries
          </a>
          <a href="#apercu" className="hover:text-[#18201C] dark:hover:text-[#ECF0ED] transition-colors whitespace-nowrap shrink-0">
            Films
          </a>
          <a href="#apercu" className="hover:text-[#18201C] dark:hover:text-[#ECF0ED] transition-colors whitespace-nowrap shrink-0">
            Mangas
          </a>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={handleLogin}
            disabled={signingIn}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2D5A47] hover:bg-[#234738] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {signingIn ? 'Connexion…' : 'Se connecter'}
          </button>
        </div>
      </header>

      <main id="apercu" className="flex-1 w-full max-w-7xl mx-auto px-6 py-12 lg:py-16 flex items-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch w-full">
          {/* Left Editorial Sanctuary Column */}
          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#2D5A47] dark:text-[#7BB89D] tracking-wide">
              Espace personnel privé · Base SQL dédiée
            </p>

            <h1 className="mt-4 font-serif text-4xl sm:text-5xl font-medium tracking-tight leading-[1.14] text-[#18201C] dark:text-[#ECF0ED] max-w-2xl">
              Votre carnet calme pour tout ce que vous lisez et regardez.
            </h1>

            <p className="mt-5 text-base sm:text-lg text-[#4E5953] dark:text-[#A3B1AA] leading-relaxed max-w-xl">
              Retrouvez vos livres, séries, films et mangas illustrés par leurs couvertures officielles.
              Notez chaque épisode ou chapitre, gardez le fil exact de votre page ou saison, et accédez à
              vos fiches récap sans jamais perdre le fil d’une histoire.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleLogin}
                disabled={signingIn}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-[#2D5A47] hover:bg-[#234738] text-white text-sm font-medium transition-colors inline-flex items-center gap-3 shadow-sm disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 1.81-1.5 3.34-3.2 4.37v3.62h5.18c3.03-2.79 4.78-6.9 4.78-11.78 0-.8-.08-1.57-.22-2.31l.12.37z"
                  />
                  <path
                    fill="currentColor"
                    opacity="0.85"
                    d="M12.18 22c4.32 0 7.95-1.43 10.6-3.88l-5.18-3.62c-1.43.96-3.27 1.53-5.42 1.53-4.17 0-7.7-2.81-8.96-6.6H-2.1v3.73C.54 18.4 5.95 22 12.18 22z"
                  />
                </svg>
                <span>{signingIn ? 'Ouverture sécurisée…' : 'Continuer avec Google'}</span>
              </button>

              <PWAInstallButton />
            </div>

            {authError && (
              <p className="mt-4 text-sm text-[#A13D3D] dark:text-[#E58A8A]">
                {authError}
              </p>
            )}

            <div className="mt-12 pt-8 border-t border-[#E4E8E3] dark:border-[#222B27] grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm">
              <div>
                <p className="font-semibold text-[#18201C] dark:text-[#ECF0ED]">Couvertures officielles</p>
                <p className="mt-1 text-xs text-[#5B6660] dark:text-[#94A19A] leading-relaxed">
                  Recherche directe des éditions, affiches cinéma, séries et tomes manga.
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#18201C] dark:text-[#ECF0ED]">Suivi précis & notes</p>
                <p className="mt-1 text-xs text-[#5B6660] dark:text-[#94A19A] leading-relaxed">
                  Dates, pages, saisons, épisodes et chapitres notés individuellement.
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#18201C] dark:text-[#ECF0ED] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#2D5A47] dark:text-[#7BB89D]" />
                  <span>Strictement personnel</span>
                </p>
                <p className="mt-1 text-xs text-[#5B6660] dark:text-[#94A19A] leading-relaxed">
                  Aucun profil public ni flux social : vos lectures n’appartiennent qu’à vous.
                </p>
              </div>
            </div>
          </div>

          {/* Right Calm Editorial Visual */}
          <div className="lg:col-span-5 flex">
            <div className="relative w-full rounded-3xl overflow-hidden border border-[#E4E8E3] dark:border-[#26302B] bg-[#EAECE9] dark:bg-[#181F1C] min-h-[360px] lg:h-full">
              <img
                src={readingNookImg}
                alt="Coin de lecture apaisant baigné de lumière naturelle avec livres et tasse de thé"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-6 text-white">
                <p className="font-serif text-lg font-medium">
                  Un seul refuge sur mobile et ordinateur
                </p>
                <p className="mt-1 text-xs text-white/85 flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Synchronisation SQL chiffrée · Application installable PWA</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
