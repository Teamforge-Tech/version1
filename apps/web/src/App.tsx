import React, { useState } from 'react';
import { LandingPage } from './components/LandingPage.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { Dashboard } from './components/Dashboard.tsx';

export const App: React.FC = () => {
  const [view, setView] = useState<'LANDING' | 'DASHBOARD'>('LANDING');
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const handleEnterStudio = () => {
    setAuthModalOpen(true);
  };

  const handleAuthSuccess = () => {
    setAuthModalOpen(false);
    setView('DASHBOARD');
  };

  const handleSignOut = () => {
    setView('LANDING');
  };

  return (
    <>
      {view === 'LANDING' ? (
        <>
          <LandingPage onEnterStudio={handleEnterStudio} />
          <AuthModal
            isOpen={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            onSuccess={handleAuthSuccess}
          />
        </>
      ) : (
        <Dashboard onSignOut={handleSignOut} />
      )}
    </>
  );
};

export default App;
