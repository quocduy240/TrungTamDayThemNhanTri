import React from 'react';
import { BrandedArticleImage } from './BrandedArticleImage';

interface BrandedArticleCoverProps {
  imageUrl?: string;
  coverR2Key?: string;
  title: string;
  pillar?: 1 | 2 | 3 | 4 | 5 | 6;
  coverCode?: string;
  categoryLabel?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Backward-compatible cover frame wrapper delegating to `<BrandedArticleImage />`.
 */
export const BrandedArticleCover: React.FC<BrandedArticleCoverProps> = ({
  imageUrl,
  coverR2Key,
  title,
  pillar,
  coverCode,
  categoryLabel,
  compact = false,
  className = '',
}) => (
  <BrandedArticleImage
    imageUrl={imageUrl}
    coverR2Key={coverR2Key}
    title={title}
    pillar={pillar}
    coverCode={coverCode}
    categoryLabel={categoryLabel}
    variant={compact ? 'card' : 'hero'}
    compact={compact}
    className={className}
  />
);
