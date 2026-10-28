import React from 'react';

interface BrandLogoProps {
  className?: string;
  variant?: 'horizontal' | 'icon';
  alt?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  className = 'h-12 w-auto object-contain',
  variant = 'horizontal',
  alt = 'Karaokeijo',
}) => {
  const src = variant === 'horizontal' ? '/logo.jpg' : '/icon.jpg';

  return (
    <img
      src={src}
      alt={alt}
      className={`rounded-2xl transition-transform ${className}`}
    />
  );
};

interface ParticipantAvatarProps {
  name: string;
  src?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export const ParticipantAvatar: React.FC<ParticipantAvatarProps> = ({
  name,
  src,
  size = 'md',
  className = '',
}) => {
  const sizeClasses = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-14 h-14 text-lg',
    xl: 'w-20 h-20 text-2xl',
  };

  const imageSrc = src || '/icon.jpg';

  return (
    <div
      className={`relative rounded-2xl overflow-hidden border-2 border-brand-yellow/80 shadow-md bg-brand-surface shrink-0 ${sizeClasses[size]} ${className}`}
      title={name}
    >
      <img
        src={imageSrc}
        alt={name}
        className="w-full h-full object-cover"
      />
    </div>
  );
};
