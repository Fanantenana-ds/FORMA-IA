import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LandingNavbar } from './LandingNavbar';
import { HeroSection } from './HeroSection';
import { FeaturesSection } from './FeaturesSection';
import { ModulesSection } from './ModulesSection';
import { MetricsSection } from './MetricsSection';
import { HowItWorksSection } from './HowItWorksSection';
import { TrustSection } from './TrustSection';
import { FinalCtaSection } from './FinalCtaSection';
import { LandingFooter } from './LandingFooter';
import { DemoRequestModal } from './DemoRequestModal';

interface LandingPageProps {
  /** Ouvre l'écran de connexion / inscription. */
  onLogin: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onLogin }) => {
  const [demoOpen, setDemoOpen] = useState(false);
  const landingRef = useRef<HTMLDivElement>(null);
  const openDemo = useCallback(() => setDemoOpen(true), []);
  const closeDemo = useCallback(() => setDemoOpen(false), []);

  useEffect(() => {
    const landing = landingRef.current;
    if (!landing || !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const elements = landing.querySelectorAll<HTMLElement>([
      'header > div > div > *',
      '.landing-hero-copy > *',
      '.landing-hero-visual',
      'main > section:not(#hero) > div[class*="max-w-"] > :not(.grid)',
      'main > section:not(#hero) > div[class*="max-w-"] > .grid > *',
      'footer > div > *',
    ].join(', '));
    const directions = [
      ['-64px', '0px'], ['64px', '0px'],
      ['0px', '50px'], ['0px', '-44px'],
      ['-44px', '40px'], ['44px', '40px'],
    ];
    const offset = Math.floor(Math.random() * directions.length);
    const observer = new IntersectionObserver((entries) => {
      entries.filter(entry => entry.isIntersecting).forEach((entry, index) => {
        const target = entry.target as HTMLElement;
        target.style.setProperty('--landing-delay', `${Math.min(index, 5) * 65}ms`);
        target.classList.add('landing-enter');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0 });

    elements.forEach((element, index) => {
      const [x, y] = directions[(index + offset) % directions.length];
      element.style.setProperty('--landing-x', x);
      element.style.setProperty('--landing-y', y);
      observer.observe(element);
    });
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={landingRef} className="forma-landing antialiased selection:bg-brand-gold selection:text-brand-darkNavy">
      <LandingNavbar onLogin={onLogin} onOpenDemo={openDemo} />
      <main>
        <HeroSection />
        <FeaturesSection />
        <ModulesSection />
        <MetricsSection />
        <HowItWorksSection />
        <TrustSection />
        <FinalCtaSection onOpenDemo={openDemo} onLogin={onLogin} />
      </main>
      <LandingFooter />
      <DemoRequestModal open={demoOpen} onClose={closeDemo} />
    </div>
  );
};

export default LandingPage;
