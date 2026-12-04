import React from 'react';
import { LANDING_IMAGES } from './landing/landingImages';
import './PageHeader.css';

const bannerImages = {
  veille: LANDING_IMAGES.module1,
  documents: LANDING_IMAGES.module2,
  finances: LANDING_IMAGES.module3,
  planning: LANDING_IMAGES.module4,
  formation: LANDING_IMAGES.module5,
  ia: LANDING_IMAGES.module6,
} as const;

type BannerImage = keyof typeof bannerImages;

export const PageBannerBackground = ({ image = 'formation' }: { image?: BannerImage }) => (
  <img className="page-banner-image" src={bannerImages[image].src} alt="" decoding="async" />
);

interface PageHeaderProps {
  icon: React.ReactNode;
  badge: string;
  title: string;
  subtitle: string;
  image: BannerImage;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ icon, badge, title, subtitle, image, actions }) => (
  <header className="page-banner mb-6 w-full px-4 py-4 sm:px-6">
    <PageBannerBackground image={image} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0">
          {/* Icône */}
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-brand-gold/35 bg-brand-gold/15 text-brand-gold">
            {icon}
          </div>
          <div className="min-w-0">
            {/* Badge */}
            <div className="mb-1 inline-flex items-center rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/75">
              {badge}
            </div>
            <h1 className="break-words text-xl font-extrabold leading-tight text-white sm:text-2xl">{title}</h1>
            <p className="mt-0.5 text-xs text-white/85">{subtitle}</p>
          </div>
        </div>
        {/* Actions optionnelles (boutons, filtres…) */}
        {actions && <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
  </header>
);
